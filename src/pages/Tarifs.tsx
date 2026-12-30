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
  ChevronDown,
  ShieldCheck,
  Award,
  CreditCard,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  UserAvatar,
  getActivePlanBadge,
  resolveUserPlanBadge,
  type PlanBadgeTier,
} from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { HeroKineticBackdrop } from "@/components/landing/HeroKineticBackdrop";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import { BillingCycleToggle } from "@/components/subscription/BillingCycleToggle";
import { PlanPricingGrid } from "@/components/subscription/PlanPricingGrid";
import {
  COMPARISON_MATRIX_ROWS,
  getMaxSemesterDiscountPercent,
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
    a: "Le forfait semestriel couvre 180 jours complets (6 mois) avec un tarif remisé et une dotation supérieure en crédits IA (4 000 crédits pour Taoïste, 12 000 crédits pour Napoléon). Toutes les formules sont prépayées sans renouvellement automatique.",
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
  const [currentTier, setCurrentTier] = useState<PlanBadgeTier | undefined>(
    undefined
  );
  const [currentPlanCode, setCurrentPlanCode] = useState<string | null>(null);
  const [currentExpiresAt, setCurrentExpiresAt] = useState<string | null>(null);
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

    const hydrateSessionPlan = async (userId: string | null, email: string | null) => {
      if (!mounted) return;
      setSessionEmail(email);
      if (!userId || !email) {
        setCurrentTier(undefined);
        setCurrentPlanCode(null);
        setCurrentExpiresAt(null);
        setAuthChecked(true);
        return;
      }

      // Affichage immédiat depuis le snapshot vérifié, puis synchronisation serveur profiles
      setCurrentTier(getActivePlanBadge().tier);
      setAuthChecked(true);

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("plan, plan_expires_at")
        .eq("id", userId)
        .maybeSingle();

      if (!mounted) return;
      const plan = profileRow?.plan || "gratuit";
      const expiresAt = profileRow?.plan_expires_at ?? null;
      setCurrentPlanCode(plan);
      setCurrentExpiresAt(expiresAt);
      setCurrentTier(resolveUserPlanBadge(null, plan, expiresAt).tier);
    };

    void supabase.auth.getSession().then(({ data: { session } }) => {
      void hydrateSessionPlan(
        session?.user?.id ?? null,
        session?.user?.email ?? null
      );
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void hydrateSessionPlan(
        session?.user?.id ?? null,
        session?.user?.email ?? null
      );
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

  const handleSelectPaidSku = async (sku: PaidSku) => {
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

  const handleSelectFreePlan = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    navigate(session ? "/dashboard" : "/auth");
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F5] dark:bg-[#0D0D0C] text-[#141413] dark:text-[#F4F2EC] selection:bg-[#C96442]/20 selection:text-[#C96442] overflow-x-clip relative">
      {/* 1. HEADER DÉTACHABLE */}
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
            className="group inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg shrink-0"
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
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#141413] dark:bg-[#FAF9F5] text-[#FAF9F5] dark:text-[#141413] hover:bg-[#C96442] dark:hover:bg-[#C96442] dark:hover:text-white px-4 py-2 text-[12.5px] font-semibold tracking-[-0.01em] transition-colors duration-200"
            >
              <span>Studio</span>
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </div>
        </motion.header>
      </div>

      {/* 2. HERO TARIFS + SÉLECTEUR MENSUEL / SEMESTRIEL PARTAGÉ */}
      <section className="relative pt-32 pb-16 sm:pt-40 sm:pb-20 overflow-hidden">
        <HeroKineticBackdrop />

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-8 text-center space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
            className="inline-flex items-center gap-2 rounded-full border border-[#141413]/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.04] backdrop-blur-md px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C96442]"
          >
            <Award aria-hidden="true" className="h-3.5 w-3.5" />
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
            Trois paliers clairs, prépayés sans renouvellement automatique.
            Chaque formule attribue son emblème officiel sur votre profil et
            votre Carte Membre.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.2, ease: EASE_EDITORIAL }}
            className="pt-3 flex justify-center"
          >
            <BillingCycleToggle
              value={billing}
              onChange={setBilling}
              maxDiscountPercent={maxDiscount}
              layoutId="dedicatedPricingToggle"
            />
          </motion.div>
        </div>
      </section>

      {/* 3. GRILLE UNIFIÉE DES 3 PLANS + PACK +500 CRÉDITS */}
      <section
        id="plans"
        className="pb-20 sm:pb-28 max-w-7xl mx-auto px-4 sm:px-8"
      >
        <PlanPricingGrid
          billingCycle={billing}
          currentTier={sessionEmail ? currentTier : undefined}
          isAuthenticated={Boolean(sessionEmail)}
          onSelectPaidSku={(sku) => void handleSelectPaidSku(sku)}
          onSelectFreePlan={() => void handleSelectFreePlan()}
          showCreditPackBanner={true}
        />
      </section>

      {/* 4. LOGOS ÉTABLISSEMENTS & MOYENS DE PAIEMENT */}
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
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[#C96442]" />
              <span>Paiement sécurisé Chariow (PCI-DSS)</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <CreditCard aria-hidden="true" className="h-4 w-4 text-[#C96442]" />
              <span>Wave • Orange Money • Visa / Mastercard</span>
            </span>
          </div>
        </div>
      </section>

      {/* 5. TABLEAU COMPARATIF SYSTÉMATIQUE */}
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

      {/* 6. FAQ TARIFS & FOOTER COMPACT */}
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
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="text-[15px] font-semibold text-[#141413] dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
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
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-foreground font-medium hover:text-primary transition-colors"
          >
            <DawJangDragonIcon className="h-5 w-5" />
            <span>Retour à l'accueil DawJang</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link
              to="/refund"
              className="underline underline-offset-4 hover:text-foreground transition-colors"
            >
              Politique de remboursement
            </Link>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">
              © 2026 DawJang · Studio Académique.
            </span>
          </div>
        </div>
      </footer>

      <ChariowCheckoutModal
        open={checkoutModalOpen}
        onOpenChange={setCheckoutModalOpen}
        sku={selectedSku}
        userEmail={sessionEmail}
        returnPath="/subscription"
        currentPlanCode={currentPlanCode}
        currentExpiresAt={currentExpiresAt}
      />
    </div>
  );
}
