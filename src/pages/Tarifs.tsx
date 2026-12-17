// src/pages/Tarifs.tsx
import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  motion,
  AnimatePresence,
  useScroll,
  useMotionValueEvent,
} from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ShieldCheck,
  Sparkles,
  Award,
  CreditCard,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatar, PlanTierIconBadge } from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { HeroKineticBackdrop } from "@/components/landing/HeroKineticBackdrop";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import {
  PRICING_CATALOG,
  PRICING_PLAN_CARDS,
  CREDIT_PACK_OFFER,
  COMPARISON_MATRIX_ROWS,
  computeSemesterSavings,
  getMaxSemesterDiscountPercent,
  formatXof,
  isPaidSku,
  type PaidSku,
} from "@/config/pricingCatalog";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

const INSTITUTION_LOGOS = [
  { code: "UCAD", name: "FMPOS Dakar" },
  { code: "UGB", name: "UFR 2S Saint-Louis" },
  { code: "UIDT", name: "UFR Santé Thiès" },
  { code: "UASZ", name: "Santé Ziguinchor" },
  { code: "UADB", name: "Santé Bambey" },
  { code: "EMS", name: "École Militaire de Santé" },
];

const PRICING_FAQS = [
  {
    q: "Comment sont activés les plans Taoïste et Napoléon après paiement ?",
    a: "L'activation est automatique dès la confirmation Chariow (Wave, Orange Money ou carte bancaire). Vos crédits IA et votre emblème (Diamant PRO ou Sceau Impérial MAJOR) apparaissent immédiatement sur votre profil.",
  },
  {
    q: "Quelle est la différence entre le forfait mensuel et le forfait semestriel ?",
    a: "Le forfait semestriel couvre 180 jours complets (6 mois) avec un tarif remisé et une dotation supérieure en crédits IA (4 000 crédits pour Taoïste, 12 000 crédits pour Napoléon).",
  },
  {
    q: "La recharge +500 crédits modifie-t-elle mon abonnement actuel ?",
    a: "Non. Le pack +500 crédits à 2 000 FCFA est une recharge ponctuelle qui s'ajoute à votre solde sans altérer votre plan ni sa date d'échéance.",
  },
  {
    q: "Puis-je tester DawJang sans moyen de paiement ?",
    a: "Oui. Le Plan Initié (0 FCFA) est attribué automatiquement à l'inscription avec vos quotas découverte quotidiens, sans carte bancaire.",
  },
];

export default function Tarifs() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { scrollY } = useScroll();
  const [detached, setDetached] = useState(false);
  const [billing, setBilling] = useState<"monthly" | "semester">("semester");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [selectedSku, setSelectedSku] = useState<PaidSku | null>(null);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);

  const maxDiscount = getMaxSemesterDiscountPercent();

  useMotionValueEvent(scrollY, "change", (latest) => {
    const shouldDetach = latest > 56;
    if (shouldDetach !== detached) setDetached(shouldDetach);
  });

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
      if (skuParam.endsWith("_monthly")) setBilling("monthly");
      if (skuParam.endsWith("_semester")) setBilling("semester");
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
    <div className="min-h-screen w-full bg-[#FAF9F5] dark:bg-[#0D0D0C] text-[#141413] dark:text-[#F4F2EC] selection:bg-[#C96442]/20 selection:text-[#C96442] overflow-x-clip relative">
      {/* =====================================================================
          1. HEADER DÉTACHABLE IDENTIQUE À LA LANDING PAGE
         ===================================================================== */}
      <div className="fixed top-0 inset-x-0 z-50 flex justify-center pointer-events-none px-3 sm:px-6">
        <motion.header
          layout
          transition={{ type: "spring", stiffness: 260, damping: 28 }}
          className={cn(
            "pointer-events-auto flex items-center justify-between transition-colors duration-300",
            detached
              ? "mt-3.5 w-full max-w-[920px] rounded-full border border-[#141413]/10 dark:border-white/12 bg-[#FAF9F5]/82 dark:bg-[#141413]/82 backdrop-blur-2xl px-4 sm:px-6 py-2.5 shadow-[0_14px_40px_-12px_rgba(20,20,19,0.14)] dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.65)]"
              : "mt-0 w-full max-w-7xl rounded-none border-b border-transparent bg-transparent px-4 sm:px-8 py-5"
          )}
        >
          <Link
            to="/"
            className="group inline-flex items-center gap-2.5 focus:outline-none shrink-0"
          >
            <DawJangDragonIcon className="h-8 w-8 text-foreground transition-transform duration-300 group-hover:scale-105" />
            <div className="flex flex-col">
              <DawJangWordmark size="md" />
              {!detached && (
                <span className="text-[10px] font-medium tracking-wide text-muted-foreground leading-none mt-0.5 hidden sm:block">
                  Studio Académique
                </span>
              )}
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 lg:gap-9">
            <Link
              to="/"
              className="text-[13.5px] font-medium tracking-[-0.01em] text-[#575550] dark:text-white/70 hover:text-[#141413] dark:hover:text-white transition-colors"
            >
              Accueil
            </Link>
            <a
              href="#plans"
              className="text-[13.5px] font-medium tracking-[-0.01em] text-[#575550] dark:text-white/70 hover:text-[#141413] dark:hover:text-white transition-colors"
            >
              Plans & Sceaux
            </a>
            <a
              href="#comparatif"
              className="text-[13.5px] font-medium tracking-[-0.01em] text-[#575550] dark:text-white/70 hover:text-[#141413] dark:hover:text-white transition-colors"
            >
              Comparatif
            </a>
            <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#C96442]">
              Tarifs
            </span>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <UserAvatar inHeader={true} />
            <ThemeToggle />
            <Link
              to="/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#141413] dark:bg-[#FAF9F5] text-[#FAF9F5] dark:text-[#141413] hover:bg-[#C96442] dark:hover:bg-[#C96442] dark:hover:text-white px-4 py-2 text-[12.5px] font-semibold tracking-[-0.01em] transition-all duration-200"
            >
              <span>Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </motion.header>
      </div>

      {/* =====================================================================
          2. HERO TARIFS + SÉLECTEUR MENSUEL / SEMESTRIEL
         ===================================================================== */}
      <section className="relative pt-32 pb-16 sm:pt-40 sm:pb-20 overflow-hidden">
        <HeroKineticBackdrop />

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-8 text-center space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
            className="inline-flex items-center gap-2 rounded-full border border-[#141413]/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.04] backdrop-blur-md px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C96442]"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Grille officielle DawJang</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.06, ease: EASE_EDITORIAL }}
            className="font-editorial text-[40px] sm:text-[58px] lg:text-[68px] font-normal tracking-[-0.025em] leading-[1.04] text-[#141413] dark:text-[#FAF9F5]"
          >
            Choisissez votre{" "}
            <span className="italic text-[#C96442]">sceau académique</span>.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.14, ease: EASE_EDITORIAL }}
            className="text-[16px] sm:text-[17.5px] text-[#575550] dark:text-white/65 max-w-2xl mx-auto leading-relaxed"
          >
            Trois paliers clairs, sans frais cachés. Chaque formule attribue
            son emblème officiel sur votre profil et votre Carte Membre.
          </motion.p>

          {/* Toggle Mensuel / Semestriel */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.2, ease: EASE_EDITORIAL }}
            className="pt-3 flex justify-center"
          >
            <div className="inline-flex max-w-full items-center p-1 rounded-full border border-[#141413]/12 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] backdrop-blur-md shadow-xs">
              {(
                [
                  {
                    id: "monthly",
                    shortLabel: "Mensuel",
                    label: "Mensuel · 30 jours",
                  },
                  {
                    id: "semester",
                    shortLabel: `Semestriel (-${maxDiscount}%)`,
                    label: `Semestriel · 180 jours (-${maxDiscount}%)`,
                  },
                ] as const
              ).map((opt) => {
                const active = billing === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBilling(opt.id)}
                    className={cn(
                      "relative rounded-full px-3.5 sm:px-5 py-2 sm:py-2.5 text-[12px] sm:text-[13px] font-semibold transition-colors whitespace-nowrap",
                      active
                        ? "text-white"
                        : "text-[#575550] dark:text-white/60 hover:text-[#141413] dark:hover:text-white"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="dedicatedPricingToggle"
                        transition={{ type: "spring", stiffness: 360, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-[#141413] dark:bg-[#C96442]"
                      />
                    )}
                    <span className="relative z-10 sm:hidden">
                      {opt.shortLabel}
                    </span>
                    <span className="relative z-10 hidden sm:inline">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          3. SECTION DES 3 PLANS & LEURS EMBLÈMES ATTRIBUÉS
         ===================================================================== */}
      <section id="plans" className="pb-20 sm:pb-28 max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {PRICING_PLAN_CARDS.map((card, idx) => {
            const sku =
              billing === "semester" ? card.semesterSku : card.monthlySku;
            const offer = PRICING_CATALOG[sku];
            const isFree = offer.amountXof === 0;
            const savings =
              card.planCode === "taoiste" || card.planCode === "napoleon"
                ? computeSemesterSavings(card.planCode)
                : null;

            return (
              <motion.article
                key={card.planCode}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.6,
                  delay: 0.1 + idx * 0.08,
                  ease: EASE_EDITORIAL,
                }}
                className={cn(
                  "relative rounded-[28px] border p-5 sm:p-9 flex flex-col justify-between transition-all duration-300",
                  card.imperialDark
                    ? "bg-[#141413] text-[#FAF9F5] border-white/15 shadow-[0_32px_80px_-22px_rgba(20,20,19,0.5)]"
                    : card.featured
                    ? "bg-white dark:bg-[#171614] border-[#C96442] shadow-[0_28px_72px_-20px_rgba(201,100,66,0.2)]"
                    : "bg-white/90 dark:bg-[#151513] border-[#141413]/10 dark:border-white/10"
                )}
              >
                <div className="space-y-6">
                  {/* Emblème attribué au plan */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <PlanTierIconBadge tier={card.tier} size="lg" />
                      <div>
                        <span
                          className={cn(
                            "font-mono text-[10px] font-semibold uppercase tracking-widest block",
                            card.imperialDark
                              ? "text-amber-300"
                              : "text-[#C96442]"
                          )}
                        >
                          Emblème {card.tier}
                        </span>
                        <span
                          className={cn(
                            "text-[11.5px]",
                            card.imperialDark
                              ? "text-white/60"
                              : "text-[#6E6C66] dark:text-white/55"
                          )}
                        >
                          {card.tier === "MAJOR"
                            ? "Sceau Étoile Impériale"
                            : card.tier === "PRO"
                            ? "Diamant Terracotta"
                            : "Boussole d'Argent"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Nom et description */}
                  <div className="space-y-2">
                    <h2 className="font-editorial text-3xl sm:text-[34px] font-normal leading-tight">
                      {card.name}
                    </h2>
                    <p
                      className={cn(
                        "text-[13.5px] leading-relaxed",
                        card.imperialDark
                          ? "text-white/65"
                          : "text-[#575550] dark:text-white/65"
                      )}
                    >
                      {card.description}
                    </p>
                  </div>

                  {/* Bloc Tarif dynamique */}
                  <div
                    className={cn(
                      "py-5 border-y",
                      card.imperialDark
                        ? "border-white/10"
                        : "border-[#141413]/[0.08] dark:border-white/10"
                    )}
                  >
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${card.planCode}-${billing}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-3xl sm:text-4xl font-semibold tabular-nums tracking-tight">
                            {isFree ? "0 FCFA" : formatXof(offer.amountXof)}
                          </span>
                          {!isFree && (
                            <span
                              className={cn(
                                "text-[13px]",
                                card.imperialDark
                                  ? "text-white/55"
                                  : "text-[#6E6C66] dark:text-white/50"
                              )}
                            >
                              / {billing === "semester" ? "semestre" : "mois"}
                            </span>
                          )}
                        </div>
                        <p
                          className={cn(
                            "font-mono text-[11.5px] mt-1.5",
                            card.imperialDark
                              ? "text-amber-300/90"
                              : "text-[#C96442]"
                          )}
                        >
                          {isFree
                            ? "Accès découverte immédiat • 0 engagement"
                            : billing === "semester" && savings
                            ? `${formatXof(savings.monthlyEquivalentXof)}/mois · Économisez ${formatXof(savings.savedXof)}`
                            : `+${offer.creditsGranted.toLocaleString("fr-FR")} crédits IA · ${offer.cycleLabel}`}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Avantages */}
                  <ul className="space-y-3">
                    {card.perks.map((perk) => (
                      <li
                        key={perk}
                        className="flex items-start gap-2.5 text-[13.5px] leading-snug"
                      >
                        <Check
                          className={cn(
                            "h-4 w-4 shrink-0 mt-0.5",
                            card.imperialDark
                              ? "text-amber-400"
                              : "text-[#C96442]"
                          )}
                        />
                        <span
                          className={cn(
                            card.imperialDark
                              ? "text-white/85"
                              : "text-[#141413]/85 dark:text-white/85"
                          )}
                        >
                          {perk}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Bouton d'action */}
                <div className="pt-8">
                  {isFree ? (
                    <button
                      type="button"
                      onClick={() => handleSelectPlan("gratuit")}
                      className="group w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141413] dark:bg-white text-white dark:text-[#141413] hover:bg-[#C96442] dark:hover:bg-[#C96442] dark:hover:text-white px-5 py-3.5 text-[13.5px] font-semibold transition-all"
                    >
                      <span>Commencer gratuitement</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSelectPlan(sku)}
                      className={cn(
                        "group w-full inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-[13.5px] font-semibold transition-all",
                        card.imperialDark
                          ? "bg-white text-[#141413] hover:bg-[#C96442] hover:text-white"
                          : "bg-[#C96442] text-white hover:bg-[#b55535]"
                      )}
                    >
                      <span>Activer {card.name}</span>
                      <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* ===================================================================
            4. SECTION RECHARGE PONCTUELLE (+500 CRÉDITS)
           =================================================================== */}
        <div className="mt-8 rounded-[24px] border border-[#141413]/10 dark:border-white/10 bg-white/85 dark:bg-[#151513] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#C96442]/12 text-[#C96442]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-editorial text-2xl">
                  {CREDIT_PACK_OFFER.name}
                </h3>
                <span className="font-mono text-sm font-semibold text-[#C96442] bg-[#C96442]/10 px-2.5 py-0.5 rounded-full">
                  {formatXof(CREDIT_PACK_OFFER.amountXof)}
                </span>
              </div>
              <p className="text-[13.5px] text-[#575550] dark:text-white/65">
                {CREDIT_PACK_OFFER.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSelectPlan("credits_500")}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full border border-[#141413]/15 dark:border-white/15 bg-transparent hover:bg-[#141413] hover:text-white dark:hover:bg-white dark:hover:text-[#141413] px-6 py-3 text-[13px] font-semibold transition-colors"
          >
            <span>Recharger +500 crédits</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* =====================================================================
          5. SECTION LOGOS ÉTABLISSEMENTS & MOYENS DE PAIEMENT
         ===================================================================== */}
      <section className="py-16 border-y border-[#141413]/[0.07] dark:border-white/[0.08] bg-[#F4F1EA]/60 dark:bg-[#111110]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
          <p className="text-center font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E6C66] dark:text-white/50">
            Adopté par les étudiants des facultés de sciences de la santé
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {INSTITUTION_LOGOS.map((inst) => (
              <div
                key={inst.code}
                className="rounded-2xl border border-[#141413]/[0.08] dark:border-white/10 bg-white/80 dark:bg-white/[0.03] px-4 py-4 text-center"
              >
                <span className="font-mono text-sm font-bold tracking-wider text-[#141413] dark:text-white block">
                  {inst.code}
                </span>
                <span className="text-[11.5px] text-[#6E6C66] dark:text-white/55 block mt-0.5">
                  {inst.name}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-[12.5px] text-[#575550] dark:text-white/60">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#C96442]" />
              <span>Paiement sécurisé Chariow (PCI-DSS)</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#C96442]" />
              <span>Wave • Orange Money • Visa / Mastercard</span>
            </span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. SECTION TABLEAU COMPARATIF SYSTÉMATIQUE
         ===================================================================== */}
      <section
        id="comparatif"
        className="py-24 sm:py-28 max-w-6xl mx-auto px-4 sm:px-8 space-y-12"
      >
        <div className="max-w-2xl space-y-2.5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C96442]">
            Comparatif détaillé
          </span>
          <h2 className="font-editorial text-3xl sm:text-5xl tracking-[-0.02em]">
            Chaque fonctionnalité, ligne par ligne.
          </h2>
        </div>

        <div className="rounded-[24px] border border-[#141413]/10 dark:border-white/10 bg-white dark:bg-[#151513] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#141413]/[0.08] dark:border-white/10 bg-[#FAF9F5] dark:bg-white/[0.02]">
                  <th className="py-4 px-6 text-[12px] font-mono uppercase tracking-wider text-[#6E6C66] dark:text-white/55">
                    Fonctionnalité
                  </th>
                  <th className="py-4 px-5 text-[13px] font-semibold">
                    Initié (STD)
                  </th>
                  <th className="py-4 px-5 text-[13px] font-semibold text-[#C96442]">
                    Taoïste (PRO)
                  </th>
                  <th className="py-4 px-5 text-[13px] font-semibold">
                    Napoléon (MAJOR)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141413]/[0.07] dark:divide-white/[0.08] text-[13.5px]">
                {COMPARISON_MATRIX_ROWS.map((row) => (
                  <tr
                    key={row.feature}
                    className="hover:bg-[#FAF9F5]/70 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-4 px-6 font-medium text-[#141413] dark:text-white/90">
                      {row.feature}
                    </td>
                    <td className="py-4 px-5 text-[#575550] dark:text-white/60">
                      {row.initie}
                    </td>
                    <td className="py-4 px-5 font-medium text-[#141413] dark:text-white">
                      {row.taoiste}
                    </td>
                    <td className="py-4 px-5 font-semibold text-[#141413] dark:text-amber-300">
                      {row.napoleon}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* =====================================================================
          7. FAQ TARIFS & FOOTER COMPACT
         ===================================================================== */}
      <section className="pb-24 max-w-3xl mx-auto px-4 sm:px-8 space-y-10">
        <div className="text-center space-y-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C96442]">
            Questions fréquentes
          </span>
          <h2 className="font-editorial text-3xl sm:text-4xl">
            Tout savoir avant de choisir.
          </h2>
        </div>

        <div className="divide-y divide-[#141413]/[0.09] dark:divide-white/10 border-y border-[#141413]/[0.09] dark:border-white/10">
          {PRICING_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left"
                >
                  <span className="text-[15px] font-semibold text-[#141413] dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-[#6E6C66] transition-transform duration-200",
                      isOpen && "rotate-180 text-[#C96442]"
                    )}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: EASE_EDITORIAL }}
                      className="overflow-hidden"
                    >
                      <p className="pt-3 text-[14px] text-[#575550] dark:text-white/65 leading-relaxed">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-[#141413]/[0.08] dark:border-white/10 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12.5px] text-muted-foreground">
          <Link to="/" className="inline-flex items-center gap-2 text-foreground font-medium hover:text-primary transition-colors">
            <DawJangDragonIcon className="h-5 w-5" />
            <span>Retour à l'accueil DawJang</span>
          </Link>
          <span className="font-mono text-[11px]">
            © 2026 DawJang · Studio Académique.
          </span>
        </div>
      </footer>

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
