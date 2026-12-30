import React, { useCallback, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUserRole } from "@/hooks/useUserRole";
import { PlanTierIconBadge } from "@/components/UserAvatar";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import {
  PRICING_CATALOG,
  computeSemesterSavings,
  formatXof,
  type PaidSku,
} from "@/config/pricingCatalog";
import { triggerHaptic } from "@/lib/mobileMotion";
import { cn } from "@/lib/utils";

export interface PlanGuardProps {
  children: React.ReactNode;
  requiredPlan?: "free" | "pro" | "premium";
  featureName?: string;
  allowBypass?: boolean;
}

export function PlanGuard({
  children,
  requiredPlan = "premium",
  featureName,
  allowBypass = false,
}: PlanGuardProps) {
  const { hasAccess, loading } = useUserRole();
  const location = useLocation();
  const navigate = useNavigate();

  const [billingCycle, setBillingCycle] = useState<"semester" | "monthly">("semester");
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // Empêche toute navigation clavier Tab dans l'aperçu flouté derrière le paywall
  const setInertPreviewRef = useCallback((el: HTMLDivElement | null) => {
    if (el) {
      el.setAttribute("inert", "");
    }
  }, []);

  const isMajor = requiredPlan === "pro";
  const planCode = isMajor ? "napoleon" : "taoiste";
  const targetTier = isMajor ? "MAJOR" : "PRO";
  const targetPlanName = isMajor ? "Plan Napoléon" : "Plan Taoïste";

  const selectedSku: PaidSku = isMajor
    ? billingCycle === "semester"
      ? "napoleon_semester"
      : "napoleon_monthly"
    : billingCycle === "semester"
    ? "taoiste_semester"
    : "taoiste_monthly";

  const offer = PRICING_CATALOG[selectedSku];
  const savings = useMemo(() => computeSemesterSavings(planCode), [planCode]);

  const perks = isMajor
    ? [
        `+${offer.creditsGranted.toLocaleString("fr-FR")} crédits IA (${
          billingCycle === "semester" ? "6 mois" : "30 j"
        })`,
        "Priorité moteur IA avancé, Examens Blancs et OCR",
        "Tout le Plan Taoïste inclus sans renouvellement auto",
      ]
    : [
        `+${offer.creditsGranted.toLocaleString("fr-FR")} crédits IA (${
          billingCycle === "semester" ? "6 mois" : "30 j"
        })`,
        "Flashcards FSRS-6, Examens, ECOS, Planning et Duels",
        "Synthèses par objectifs et Professeur MOR 24h/24",
      ];

  if (
    allowBypass ||
    requiredPlan === "free" ||
    (!loading && hasAccess(requiredPlan))
  ) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div
        className="flex min-h-[40dvh] items-center justify-center text-xs text-muted-foreground"
        role="status"
      >
        Vérification de votre accès…
      </div>
    );
  }

  return (
    <div
      data-plan-guard-preview="true"
      className="relative min-h-[calc(100dvh-7.5rem)] w-full overflow-hidden"
    >
      {/* Aperçu vivant flouté du studio verrouillé */}
      <div
        ref={setInertPreviewRef}
        aria-hidden="true"
        className="pointer-events-none select-none max-h-[calc(100dvh-7.5rem)] overflow-hidden opacity-55 blur-[7px] saturate-75"
      >
        {children}
      </div>

      {/* Dégradé de lisibilité ancré vers le bas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/35 via-background/75 to-background"
      />

      {/* Surface de conversion directe (bottom-sheet flottante sur mobile, carte centrée sur desktop) */}
      <div className="absolute inset-0 z-10 flex items-end justify-center p-3 pb-4 sm:items-center sm:p-6">
        <section
          aria-label={`Débloquer ${featureName || targetPlanName}`}
          className="w-full max-w-[440px] rounded-[24px] border border-border/90 bg-card/95 p-5 sm:p-6 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.3)] backdrop-blur-xl space-y-4"
        >
          {/* En-tête compact */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <PlanTierIconBadge tier={targetTier} size="md" />
              <div className="min-w-0">
                <h2 className="truncate font-display text-[18px] sm:text-[20px] font-semibold leading-tight tracking-tight text-foreground">
                  {featureName ? `Débloquer ${featureName}` : `Passer au ${targetPlanName}`}
                </h2>
                <span className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-primary">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>{targetPlanName}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Bascule Mensuel / Semestriel intégrée */}
          <div
            role="tablist"
            aria-label="Durée de l'offre"
            className="grid grid-cols-2 rounded-xl border border-border/80 bg-secondary/60 p-1 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === "monthly"}
              onClick={() => {
                triggerHaptic("light");
                setBillingCycle("monthly");
              }}
              className={cn(
                "h-9 rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                billingCycle === "monthly"
                  ? "bg-card text-foreground font-semibold shadow-sm"
                  : "text-muted-foreground"
              )}
            >
              Mensuel
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === "semester"}
              onClick={() => {
                triggerHaptic("light");
                setBillingCycle("semester");
              }}
              className={cn(
                "h-9 rounded-lg font-medium transition-colors inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                billingCycle === "semester"
                  ? "bg-card text-foreground font-semibold shadow-sm"
                  : "text-muted-foreground"
              )}
            >
              <span>Semestriel</span>
              <span className="font-mono text-[10.5px] font-bold text-primary">
                -{savings.discountPercent}%
              </span>
            </button>
          </div>

          {/* Prix & bénéfices condensés */}
          <div className="flex items-baseline justify-between gap-2 rounded-xl border border-border/75 bg-secondary/35 px-3.5 py-2.5">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-[22px] font-bold tracking-tight text-foreground tabular-nums">
                {formatXof(offer.amountXof)}
              </span>
              <span className="text-[11.5px] text-muted-foreground">
                / {billingCycle === "semester" ? "6 mois" : "30 j"}
              </span>
            </div>
            {billingCycle === "semester" && (
              <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                ~{formatXof(savings.monthlyEquivalentXof)}/mois
              </span>
            )}
          </div>

          <ul className="space-y-2 text-[12.5px] text-foreground/90">
            {perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2 leading-snug">
                <Check
                  aria-hidden="true"
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                />
                <span>{perk}</span>
              </li>
            ))}
          </ul>

          {/* 1 tap -> ChariowCheckoutModal (Wave / Orange Money / Carte) */}
          <div className="space-y-2 pt-1">
            <Button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                setCheckoutOpen(true);
              }}
              className="h-11 w-full rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground text-[13.5px] font-semibold gap-2 active:scale-[0.98] transition-transform"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Activer maintenant ({formatXof(offer.amountXof)})</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>

            <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
              <span>Wave, Orange Money, Carte</span>
              <button
                type="button"
                onClick={() => navigate("/subscription")}
                className="font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Voir tous les plans
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Checkout instantané sans quitter la page */}
      <ChariowCheckoutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        sku={selectedSku}
        returnPath={location.pathname}
      />
    </div>
  );
}

export default PlanGuard;
