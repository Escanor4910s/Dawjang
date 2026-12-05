// src/components/landing/PricingSection.tsx
// Section tarifaire Landing synchronisée sur la source de vérité unique src/config/pricingCatalog.ts.

import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PlanTierIconBadge } from "@/components/UserAvatar";
import {
  PRICING_CATALOG,
  PRICING_PLAN_CARDS,
  computeSemesterSavings,
  formatXof,
} from "@/config/pricingCatalog";
import { cn } from "@/lib/utils";

const PricingSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section
      id="pricing"
      ref={ref}
      className="py-20 bg-[#FAF8F5] dark:bg-[#111110] border-t border-[#E6E1D9] dark:border-white/10"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          className="text-center mb-12 max-w-2xl mx-auto space-y-2.5"
        >
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C96442]">
            GRILLE OFFICIELLE DAWJANG
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#141312] dark:text-[#FAF8F5]">
            Des tarifs clairs, sans surprise.
          </h2>
          <p className="text-[14.5px] text-[#5E5B55] dark:text-white/65">
            Démarrez gratuitement avec le Plan Initié, puis passez à Taoïste ou
            Napoléon via paiement sécurisé Chariow (Wave, Orange Money, Carte).
          </p>
        </motion.div>

        <div className="grid sm:grid-cols-3 gap-5 mb-10">
          {PRICING_PLAN_CARDS.map((card, i) => {
            const monthlyOffer = PRICING_CATALOG[card.monthlySku];
            const semesterSavings =
              card.planCode === "taoiste" || card.planCode === "napoleon"
                ? computeSemesterSavings(card.planCode)
                : null;

            return (
              <motion.div
                key={card.planCode}
                initial={{ opacity: 0, y: 18 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.38, delay: i * 0.07 }}
                className={cn(
                  "rounded-2xl p-6 border flex flex-col justify-between text-left transition-colors",
                  card.imperialDark
                    ? "bg-[#141312] text-[#FAF8F5] border-white/15"
                    : card.featured
                    ? "bg-white dark:bg-[#191816] border-[#C96442] shadow-sm"
                    : "bg-white dark:bg-[#171614] border-[#E6E1D9] dark:border-white/10"
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <PlanTierIconBadge tier={card.tier} size="md" />
                    <span
                      className={cn(
                        "font-mono text-[10px] font-semibold uppercase tracking-wider",
                        card.imperialDark ? "text-amber-300" : "text-[#C96442]"
                      )}
                    >
                      {card.tier}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-serif text-xl font-normal">{card.name}</h3>
                    <p
                      className={cn(
                        "text-[12.5px] mt-0.5",
                        card.imperialDark
                          ? "text-white/65"
                          : "text-[#5E5B55] dark:text-white/65"
                      )}
                    >
                      {card.tagline}
                    </p>
                  </div>

                  <div
                    className={cn(
                      "pt-3 border-t",
                      card.imperialDark
                        ? "border-white/10"
                        : "border-[#ECE7DF] dark:border-white/10"
                    )}
                  >
                    <p className="font-mono text-2xl font-semibold tabular-nums">
                      {monthlyOffer.amountXof === 0
                        ? "0 FCFA"
                        : formatXof(monthlyOffer.amountXof)}
                    </p>
                    <p
                      className={cn(
                        "font-mono text-[11px] mt-0.5",
                        card.imperialDark
                          ? "text-white/60"
                          : "text-muted-foreground"
                      )}
                    >
                      {semesterSavings
                        ? `/ mois · ou ${formatXof(semesterSavings.semesterPriceXof)} / sem. (-${semesterSavings.discountPercent}%)`
                        : "Gratuit · Quotas découverte"}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ delay: 0.25 }}
          className="text-center"
        >
          <Button
            asChild
            size="lg"
            className="rounded-xl bg-[#141312] hover:bg-[#C96442] dark:bg-[#C96442] dark:hover:bg-[#b55535] text-white group"
          >
            <Link to="/tarifs" className="inline-flex items-center gap-2">
              Comparer les formules & tarifs
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
};

export default PricingSection;
