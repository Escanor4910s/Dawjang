// src/components/subscription/PlanPricingGrid.tsx
import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Lock, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlanTierIconBadge, type PlanBadgeTier } from "@/components/UserAvatar";
import {
  CREDIT_PACK_OFFER,
  PRICING_CATALOG,
  PRICING_PLAN_CARDS,
  computeSemesterSavings,
  formatXof,
  type PaidSku,
} from "@/config/pricingCatalog";
import { cn } from "@/lib/utils";

const TIER_RANK: Record<PlanBadgeTier, number> = {
  STD: 0,
  PRO: 1,
  MAJOR: 2,
};

export interface PlanPricingGridProps {
  billingCycle: "monthly" | "semester";
  /** Palier actif si l'utilisateur est connecté ; undefined sur la page publique déconnectée */
  currentTier?: PlanBadgeTier;
  isAuthenticated: boolean;
  onSelectPaidSku: (sku: PaidSku) => void;
  onSelectFreePlan?: () => void;
  showCreditPackBanner?: boolean;
}

export function PlanPricingGrid({
  billingCycle,
  currentTier,
  isAuthenticated,
  onSelectPaidSku,
  onSelectFreePlan,
  showCreditPackBanner = true,
}: PlanPricingGridProps) {
  const currentRank = currentTier ? TIER_RANK[currentTier] : -1;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {PRICING_PLAN_CARDS.map((card) => {
          const sku =
            billingCycle === "monthly" ? card.monthlySku : card.semesterSku;
          const offer = PRICING_CATALOG[sku];
          const isFree = offer.amountXof === 0;
          const cardRank = TIER_RANK[card.tier];
          const isCurrent = isAuthenticated && currentTier === card.tier;
          const isIncludedInHigher =
            isAuthenticated && !isFree && currentRank > cardRank;
          const savings =
            card.planCode === "taoiste" || card.planCode === "napoleon"
              ? computeSemesterSavings(card.planCode)
              : null;

          const isDarkCard = Boolean(card.imperialDark);
          const isFeatured = Boolean(card.featured);

          let ctaLabel = `Choisir ${card.name}`;
          if (isFree) {
            ctaLabel = isCurrent
              ? "Formule actuelle"
              : isAuthenticated
              ? "Inclus dans votre compte"
              : "Commencer gratuitement";
          } else if (isCurrent) {
            ctaLabel = `Prolonger (+${offer.durationDays} j)`;
          } else if (isIncludedInHigher) {
            ctaLabel = "Inclus dans Napoléon";
          } else if (isAuthenticated && currentRank > 0 && cardRank > currentRank) {
            ctaLabel = `Passer à ${card.name}`;
          }

          return (
            <article
              key={card.planCode}
              className={cn(
                "relative rounded-2xl border p-6 sm:p-7 flex flex-col justify-between transition-[border-color,box-shadow] duration-200",
                isDarkCard
                  ? "bg-[#151413] text-[#FAF9F5] border-white/15 shadow-lg"
                  : isFeatured
                  ? "bg-card text-card-foreground border-primary ring-1 ring-primary/20 shadow-md"
                  : "bg-card text-card-foreground border-border"
              )}
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <PlanTierIconBadge tier={card.tier} size="md" />
                    <div>
                      <span
                        className={cn(
                          "font-mono text-[10px] font-semibold uppercase tracking-widest block",
                          isDarkCard ? "text-amber-300" : "text-primary"
                        )}
                      >
                        {card.badgeTag}
                      </span>
                      <h3 className="font-display text-2xl font-semibold tracking-tight leading-tight mt-0.5">
                        {card.name}
                      </h3>
                    </div>
                  </div>

                  {isCurrent ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
                        isDarkCard
                          ? "border-amber-300/40 bg-amber-300/15 text-amber-300"
                          : "border-primary/35 bg-primary/10 text-primary"
                      )}
                    >
                      Actif
                    </span>
                  ) : isFeatured ? (
                    <span className="shrink-0 rounded-full bg-primary/10 border border-primary/25 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                      Populaire
                    </span>
                  ) : null}
                </div>

                <p
                  className={cn(
                    "text-[13px] leading-relaxed",
                    isDarkCard ? "text-white/70" : "text-muted-foreground"
                  )}
                >
                  {card.description}
                </p>

                {/* Bloc Prix */}
                <div
                  className={cn(
                    "py-4 border-y space-y-1.5",
                    isDarkCard ? "border-white/10" : "border-border"
                  )}
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${card.planCode}-${billingCycle}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-1.5"
                    >
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
                          {formatXof(offer.amountXof)}
                        </span>
                        <span
                          className={cn(
                            "text-[12.5px]",
                            isDarkCard
                              ? "text-white/60"
                              : "text-muted-foreground"
                          )}
                        >
                          {isFree
                            ? "· pour toujours"
                            : billingCycle === "monthly"
                            ? "/ 30 jours"
                            : "/ 6 mois"}
                        </span>
                      </div>

                      {isFree ? (
                        <p className="font-mono text-[11.5px] text-muted-foreground">
                          Découverte immédiate · Aucune carte requise
                        </p>
                      ) : billingCycle === "semester" && savings ? (
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-mono tabular-nums">
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 font-semibold",
                              isDarkCard
                                ? "bg-emerald-400/15 text-emerald-300"
                                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            )}
                          >
                            -{savings.discountPercent}% · Économisez{" "}
                            {formatXof(savings.savedXof)}
                          </span>
                          <span
                            className={cn(
                              isDarkCard
                                ? "text-white/60"
                                : "text-muted-foreground"
                            )}
                          >
                            (~{formatXof(savings.monthlyEquivalentXof)}/mois)
                          </span>
                        </div>
                      ) : (
                        <p
                          className={cn(
                            "font-mono text-[11.5px] tabular-nums",
                            isDarkCard ? "text-amber-300/90" : "text-primary"
                          )}
                        >
                          +{offer.creditsGranted.toLocaleString("fr-FR")} crédits
                          IA · Accès prépayé 30 jours
                        </p>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Tous les avantages du catalogue */}
                <ul className="space-y-2.5 text-[13px]">
                  {card.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2.5">
                      <Check
                        aria-hidden="true"
                        className={cn(
                          "h-4 w-4 shrink-0 mt-0.5",
                          isDarkCard ? "text-amber-300" : "text-primary"
                        )}
                      />
                      <span
                        className={cn(
                          "leading-snug",
                          isDarkCard ? "text-white/85" : "text-foreground/90"
                        )}
                      >
                        {perk}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Bouton CTA */}
              <div className="pt-6 mt-2">
                {isFree ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isAuthenticated}
                    onClick={onSelectFreePlan}
                    className="w-full h-11 rounded-xl text-[13.5px] font-semibold"
                  >
                    {ctaLabel}
                  </Button>
                ) : isIncludedInHigher ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled
                    className="w-full h-11 rounded-xl text-[13px] font-medium gap-2 opacity-70"
                  >
                    <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{ctaLabel}</span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => onSelectPaidSku(sku as PaidSku)}
                    className={cn(
                      "w-full h-11 rounded-xl text-[13.5px] font-semibold gap-2 transition-colors",
                      isDarkCard
                        ? "bg-[#FAF9F5] text-[#151413] hover:bg-primary hover:text-white"
                        : isFeatured
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "bg-foreground text-background hover:bg-primary hover:text-primary-foreground"
                    )}
                  >
                    <span>{ctaLabel}</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Bandeau discret Recharge +500 Crédits IA */}
      {showCreditPackBanner && (
        <div className="rounded-2xl border border-border bg-card p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary">
              <Zap aria-hidden="true" className="h-4 w-4" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-[14.5px] font-semibold text-foreground">
                  {CREDIT_PACK_OFFER.name}
                </h4>
                <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-foreground">
                  {formatXof(CREDIT_PACK_OFFER.amountXof)}
                </span>
              </div>
              <p className="text-[12.5px] text-muted-foreground">
                Ajoute immédiatement +{CREDIT_PACK_OFFER.creditsGranted} crédits
                IA à votre solde sans modifier votre plan ni sa date d'échéance.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => onSelectPaidSku(CREDIT_PACK_OFFER.sku as PaidSku)}
            className="rounded-xl h-10 px-4 text-[13px] font-semibold shrink-0 gap-1.5 hover:border-primary hover:text-primary"
          >
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Recharger +500 crédits</span>
          </Button>
        </div>
      )}
    </div>
  );
}
