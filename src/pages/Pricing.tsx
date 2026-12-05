// src/pages/Pricing.tsx
// Page publique /tarifs — consomme EXCLUSIVEMENT src/config/pricingCatalog.ts.
// Aucun paiement simulé localStorage : redirige vers /auth si déconnecté,
// sinon ouvre ChariowCheckoutModal (redirection serveur vérifiée).

import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PlanTierIconBadge, UserAvatar } from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import {
  COMPARISON_MATRIX_ROWS,
  CREDIT_PACK_OFFER,
  PRICING_CATALOG,
  PRICING_PLAN_CARDS,
  computeSemesterSavings,
  formatXof,
  getMaxSemesterDiscountPercent,
  isPaidSku,
  type PaidSku,
} from "@/config/pricingCatalog";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export default function Pricing() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [billingCycle, setBillingCycle] = useState<"monthly" | "semester">(
    "semester"
  );
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [selectedSku, setSelectedSku] = useState<PaidSku | null>(null);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);

  const maxDiscount = useMemo(() => getMaxSemesterDiscountPercent(), []);

  useEffect(() => {
    window.scrollTo(0, 0);
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      setSessionEmail(session?.user?.email ?? null);
      setAuthChecked(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setSessionEmail(session?.user?.email ?? null);
      setAuthChecked(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Ouvre automatiquement la modale si retour depuis /auth?next=/tarifs&sku=...
  useEffect(() => {
    if (!authChecked) return;
    const skuParam = searchParams.get("sku");
    if (!skuParam || !isPaidSku(skuParam)) return;

    if (sessionEmail) {
      if (skuParam.endsWith("_monthly")) setBillingCycle("monthly");
      if (skuParam.endsWith("_semester")) setBillingCycle("semester");
      setSelectedSku(skuParam);
      setCheckoutModalOpen(true);

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("sku");
      setSearchParams(nextParams, { replace: true });
    }
  }, [authChecked, sessionEmail, searchParams, setSearchParams]);

  const handleSelectPlan = async (sku: string) => {
    if (sku === "gratuit") {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      navigate(session ? "/dashboard" : "/auth");
      return;
    }

    if (!isPaidSku(sku)) return;

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      navigate(`/auth?next=/tarifs&sku=${encodeURIComponent(sku)}`);
      return;
    }

    setSessionEmail(session.user.email ?? null);
    setSelectedSku(sku);
    setCheckoutModalOpen(true);
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF8F5] dark:bg-[#111110] text-[#141312] dark:text-[#FAF8F5] selection:bg-[#C96442]/20 selection:text-[#C96442]">
      {/* Header éditorial épuré */}
      <header className="sticky top-0 z-50 border-b border-[#E6E1D9] dark:border-white/10 bg-[#FAF8F5]/92 dark:bg-[#111110]/92 backdrop-blur-xl py-3.5">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="group inline-flex items-center gap-2.5 focus:outline-none"
          >
            <DawJangDragonIcon className="h-9 w-9 text-foreground transition-transform duration-300 group-hover:scale-105" />
            <div className="flex flex-col">
              <DawJangWordmark size="md" />
              <span className="text-[10.5px] font-medium text-muted-foreground leading-none mt-0.5">
                Studio Académique
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1 rounded-full border border-[#E5E0D8] dark:border-white/12 bg-white/85 dark:bg-[#1A1917] px-2 py-1">
            <Link
              to="/"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#5E5B55] dark:text-white/70 hover:text-[#141312] dark:hover:text-white transition-colors"
            >
              ← Accueil
            </Link>
            <span className="rounded-full bg-[#C96442]/12 px-3.5 py-1.5 text-[13px] font-semibold text-[#C96442]">
              Tarifs & Formules
            </span>
            <Link
              to="/subscription"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#5E5B55] dark:text-white/70 hover:text-[#141312] dark:hover:text-white transition-colors"
            >
              Ma souscription
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <UserAvatar inHeader={true} />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-14 sm:py-20 space-y-16">
        {/* En-tête + Sélecteur Mensuel / Semestriel */}
        <section className="text-center max-w-3xl mx-auto space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C96442]/30 bg-[#C96442]/8 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C96442]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>GRILLE OFFICIELLE · ACTIVATION SERVEUR INSTANTANÉE</span>
          </div>

          <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-normal tracking-tight leading-[1.06] text-[#141312] dark:text-[#FAF8F5]">
            Une grille tarifaire claire, calibrée pour votre semestre.
          </h1>

          <p className="text-[15.5px] text-[#5E5B55] dark:text-white/65 leading-relaxed max-w-2xl mx-auto">
            Commencez gratuitement sur le Plan Initié, puis passez à{" "}
            <strong className="font-semibold text-[#141312] dark:text-white">
              Taoïste
            </strong>{" "}
            ou{" "}
            <strong className="font-semibold text-[#141312] dark:text-white">
              Napoléon
            </strong>{" "}
            par Wave, Orange Money ou Carte bancaire via notre partenaire
            sécurisé Chariow.
          </p>

          <div className="inline-flex items-center rounded-xl border border-[#DFD9CF] dark:border-white/12 bg-white dark:bg-[#191816] p-1 shadow-2xs mt-2">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={cn(
                "rounded-lg px-4 py-2 text-[13px] font-semibold transition-all",
                billingCycle === "monthly"
                  ? "bg-[#141312] text-white dark:bg-[#FAF8F5] dark:text-[#141312]"
                  : "text-[#6B6760] dark:text-white/65 hover:text-[#141312] dark:hover:text-white"
              )}
            >
              Mensuel · 30 jours
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("semester")}
              className={cn(
                "rounded-lg px-4 py-2 text-[13px] font-semibold transition-all flex items-center gap-2",
                billingCycle === "semester"
                  ? "bg-[#C96442] text-white"
                  : "text-[#6B6760] dark:text-white/65 hover:text-[#141312] dark:hover:text-white"
              )}
            >
              <span>Semestriel · 180 jours</span>
              <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums">
                -{maxDiscount}%
              </span>
            </button>
          </div>
        </section>

        {/* 3 Cartes Formules */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {PRICING_PLAN_CARDS.map((card) => {
            const sku =
              billingCycle === "monthly" ? card.monthlySku : card.semesterSku;
            const offer = PRICING_CATALOG[sku];
            const savings =
              card.planCode === "taoiste" || card.planCode === "napoleon"
                ? computeSemesterSavings(card.planCode)
                : null;

            return (
              <article
                key={card.planCode}
                className={cn(
                  "rounded-2xl border p-7 flex flex-col justify-between space-y-6 transition-all",
                  card.imperialDark
                    ? "bg-[#141312] text-[#FAF8F5] border-white/15 shadow-[0_22px_50px_-18px_rgba(0,0,0,0.45)]"
                    : card.featured
                    ? "bg-white dark:bg-[#191816] border-[#C96442] shadow-[0_22px_45px_-20px_rgba(201,100,66,0.28)]"
                    : "bg-white/90 dark:bg-[#171614] border-[#E5E0D8] dark:border-white/10"
                )}
              >
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <PlanTierIconBadge tier={card.tier} size="lg" />
                      <div>
                        <span
                          className={cn(
                            "font-mono text-[10px] font-semibold uppercase tracking-[0.11em] block",
                            card.imperialDark
                              ? "text-amber-300"
                              : "text-[#C96442]"
                          )}
                        >
                          {card.badgeTag}
                        </span>
                        <h2 className="font-serif text-2xl sm:text-[27px] font-normal leading-tight mt-0.5">
                          {card.name}
                        </h2>
                      </div>
                    </div>
                  </div>

                  <p
                    className={cn(
                      "text-[13.5px] leading-relaxed",
                      card.imperialDark
                        ? "text-white/70"
                        : "text-[#5E5B55] dark:text-white/65"
                    )}
                  >
                    {card.description}
                  </p>

                  {/* Bloc Tarif tabulaire */}
                  <div
                    className={cn(
                      "pt-4 border-t space-y-2",
                      card.imperialDark
                        ? "border-white/10"
                        : "border-[#ECE7DF] dark:border-white/10"
                    )}
                  >
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-mono text-3xl sm:text-[34px] font-semibold tracking-tight tabular-nums">
                        {formatXof(offer.amountXof)}
                      </span>
                      <span
                        className={cn(
                          "font-mono text-[12px]",
                          card.imperialDark
                            ? "text-white/60"
                            : "text-muted-foreground"
                        )}
                      >
                        {offer.amountXof === 0
                          ? "· gratuit"
                          : billingCycle === "monthly"
                          ? "/ 30 jours"
                          : "/ 180 jours"}
                      </span>
                    </div>

                    {billingCycle === "semester" && savings ? (
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                        <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                          -{savings.discountPercent}% · Économisez{" "}
                          {formatXof(savings.savedXof)}
                        </span>
                        <span
                          className={cn(
                            card.imperialDark
                              ? "text-white/55"
                              : "text-muted-foreground"
                          )}
                        >
                          soit ~{formatXof(savings.monthlyEquivalentXof)}/mois
                        </span>
                      </div>
                    ) : (
                      <p
                        className={cn(
                          "font-mono text-[11px] tabular-nums",
                          card.imperialDark
                            ? "text-white/60"
                            : "text-muted-foreground"
                        )}
                      >
                        {offer.creditsGranted > 0
                          ? `+${offer.creditsGranted.toLocaleString("fr-FR")} crédits IA crédités à l'activation`
                          : "Quotas découverte inclus · 0 FCFA"}
                      </p>
                    )}
                  </div>

                  {/* Liste des capacités */}
                  <ul
                    className={cn(
                      "space-y-2.5 pt-4 border-t text-[13px]",
                      card.imperialDark
                        ? "border-white/10"
                        : "border-[#ECE7DF] dark:border-white/10"
                    )}
                  >
                    {card.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2.5">
                        <Check
                          className={cn(
                            "h-4 w-4 shrink-0 mt-0.5",
                            card.imperialDark
                              ? "text-amber-300"
                              : "text-[#C96442]"
                          )}
                        />
                        <span className="leading-snug">{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  type="button"
                  onClick={() => void handleSelectPlan(sku)}
                  variant={card.featured ? "default" : "outline"}
                  className={cn(
                    "w-full h-11 rounded-xl text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-all",
                    card.imperialDark
                      ? "bg-[#C96442] hover:bg-[#b55535] text-white border-0"
                      : card.featured
                      ? "bg-[#141312] hover:bg-[#C96442] dark:bg-[#FAF8F5] dark:text-[#141312] dark:hover:bg-[#C96442] dark:hover:text-white text-white"
                      : "border-[#DCD6CC] dark:border-white/15 bg-transparent hover:bg-[#F3EFE7] dark:hover:bg-white/5 text-[#141312] dark:text-white"
                  )}
                >
                  <span>
                    {card.planCode === "gratuit"
                      ? sessionEmail
                        ? "Accéder au Studio gratuit"
                        : "Créer mon compte gratuit"
                      : `Choisir ${card.name}`}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </article>
            );
          })}
        </section>

        {/* Bandeau Recharge ponctuelle de crédits */}
        <section className="rounded-2xl border border-[#E5E0D8] dark:border-white/12 bg-white dark:bg-[#171614] p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C96442]/30 bg-[#C96442]/10 text-[#C96442]">
              <Zap className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#C96442]">
                RECHARGE PONCTUELLE SANS CHANGER DE PLAN
              </span>
              <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#141312] dark:text-white">
                {CREDIT_PACK_OFFER.name}
              </h3>
              <p className="text-[13px] text-[#5E5B55] dark:text-white/65 max-w-xl">
                {CREDIT_PACK_OFFER.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-left md:text-right">
              <span className="font-mono text-2xl font-semibold tabular-nums block">
                {formatXof(CREDIT_PACK_OFFER.amountXof)}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                +{CREDIT_PACK_OFFER.creditsGranted} crédits IA
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSelectPlan(CREDIT_PACK_OFFER.sku)}
              className="h-10 rounded-xl border-[#141312] dark:border-white/25 hover:bg-[#141312] hover:text-white dark:hover:bg-[#C96442] dark:hover:border-[#C96442] px-4 text-[13px] font-semibold gap-1.5"
            >
              <span>Recharger</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </section>

        {/* Matrice comparative */}
        <section className="rounded-2xl border border-[#E5E0D8] dark:border-white/12 bg-white dark:bg-[#171614] overflow-hidden">
          <div className="p-6 sm:p-7 border-b border-[#ECE7DF] dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-serif text-2xl font-normal text-[#141312] dark:text-white">
                Comparatif détaillé des 3 formules
              </h3>
              <p className="text-[13px] text-[#5E5B55] dark:text-white/65 mt-0.5">
                Toutes les transactions sont vérifiées côté serveur et protégées
                contre le double débit.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#5E5B55] dark:text-white/65">
              <ShieldCheck className="h-4 w-4 text-[#C96442]" />
              <span>Paiement hébergé Chariow · PCI-DSS</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#ECE7DF] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.02] font-mono text-[10.5px] uppercase tracking-wider text-[#6B6760] dark:text-white/60">
                  <th className="py-3.5 px-6">Capacité</th>
                  <th className="py-3.5 px-4 text-center">Initié (STD)</th>
                  <th className="py-3.5 px-4 text-center text-[#C96442] font-semibold">
                    Taoïste (PRO)
                  </th>
                  <th className="py-3.5 px-6 text-center text-[#141312] dark:text-amber-300 font-semibold">
                    Napoléon (MAJOR)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBE3] dark:divide-white/8 text-[13px]">
                {COMPARISON_MATRIX_ROWS.map((row) => (
                  <tr
                    key={row.feature}
                    className="hover:bg-[#FAF8F5]/70 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3.5 px-6 font-medium text-[#141312] dark:text-white">
                      {row.feature}
                    </td>
                    <td className="py-3.5 px-4 text-center text-[#6B6760] dark:text-white/60 font-mono text-[12px] tabular-nums">
                      {row.initie}
                    </td>
                    <td className="py-3.5 px-4 text-center font-semibold text-[#C96442] font-mono text-[12px] tabular-nums">
                      {row.taoiste}
                    </td>
                    <td className="py-3.5 px-6 text-center font-semibold text-[#141312] dark:text-white font-mono text-[12px] tabular-nums">
                      {row.napoleon}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Note sécurité discrète */}
        <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12px] text-[#6B6760] dark:text-white/60 pb-4">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[#C96442]" />
            Zéro carte bancaire stockée sur DawJang
          </span>
          <span>·</span>
          <span>Wave, Orange Money, Free Money, MTN/Moov, Visa & Mastercard</span>
          <span>·</span>
          <span>Résiliation en 1 clic depuis Ma souscription</span>
        </footer>
      </main>

      <ChariowCheckoutModal
        open={checkoutModalOpen}
        onOpenChange={setCheckoutModalOpen}
        sku={selectedSku}
        userEmail={sessionEmail}
        returnPath="/subscription"
      />
    </div>
  );
}
