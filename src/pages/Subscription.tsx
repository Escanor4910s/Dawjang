// src/pages/Subscription.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, MoreHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  resolveUserPlanBadge,
  syncUserProfileWithBackend,
  type PlanBadgeTier,
} from "@/components/UserAvatar";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import { openOfficialReceipt } from "@/components/subscription/receiptGenerator";
import {
  CREDIT_PACK_OFFER,
  PRICING_CATALOG,
  computeSemesterSavings,
  formatPlanDisplayName,
  formatXof,
  getMaxSemesterDiscountPercent,
  isPaidSku,
  type PaidSku,
} from "@/config/pricingCatalog";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { notify } from "@/lib/notificationHub";
import { cn } from "@/lib/utils";

interface PaymentRecord {
  id: string;
  provider: string;
  provider_transaction_id: string | null;
  checkout_ref: string | null;
  plan_code: string | null;
  billing_cycle: string | null;
  expected_amount_xof: number | null;
  paid_amount_xof: number | null;
  amount?: number | null;
  currency: string | null;
  credits_granted: number | null;
  duration_days: number | null;
  status: "pending" | "completed" | "failed" | "refunded" | "cancelled" | string;
  created_at: string;
  completed_at: string | null;
}

interface ServerProfileSubscription {
  plan: string;
  plan_expires_at: string | null;
  plan_updated_at: string | null;
  credits: number;
  displayName: string;
}

interface CleanPlanSpec {
  code: "gratuit" | "taoiste" | "napoleon";
  tier: PlanBadgeTier;
  rank: number;
  name: string;
  subtitle: string;
  monthlySku: "gratuit" | PaidSku;
  semesterSku: "gratuit" | PaidSku;
  recommended?: boolean;
  staticFeatures: string[];
}

const PLAN_SPECS: CleanPlanSpec[] = [
  {
    code: "gratuit",
    tier: "STD",
    rank: 0,
    name: "Initié",
    subtitle: "Pour découvrir l'atelier sans engagement.",
    monthlySku: "gratuit",
    semesterSku: "gratuit",
    staticFeatures: [
      "5 QCM IA et 1 synthèse par jour",
      "Import unitaire de cours",
      "Constructeur manuel de QCM",
      "Suivi de progression",
    ],
  },
  {
    code: "taoiste",
    tier: "PRO",
    rank: 1,
    name: "Taoïste",
    subtitle: "Tout le nécessaire pour réussir le semestre.",
    monthlySku: "taoiste_monthly",
    semesterSku: "taoiste_semester",
    recommended: true,
    staticFeatures: [
      "QCM IA sur les 6 formats officiels",
      "Flashcards FSRS, Examen, ECOS et Duels",
      "Synthèses par objectifs et Professeur MOR",
    ],
  },
  {
    code: "napoleon",
    tier: "MAJOR",
    rank: 2,
    name: "Napoléon",
    subtitle: "Puissance maximale pour les concours et l'Internat.",
    monthlySku: "napoleon_monthly",
    semesterSku: "napoleon_semester",
    staticFeatures: [
      "Priorité moteur IA avancé et examens blancs",
      "Audit d'annales intensif et OCR multi-pages",
      "Toutes les capacités Taoïste incluses",
    ],
  },
];

const TIER_RANK: Record<PlanBadgeTier, number> = { STD: 0, PRO: 1, MAJOR: 2 };
const STALE_PENDING_MS = 60 * 60 * 1000;

function formatDateLong(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatDateShort(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function isStalePending(row: PaymentRecord): boolean {
  if (row.status !== "pending") return false;
  const ms = new Date(row.created_at).getTime();
  return !Number.isNaN(ms) && Date.now() - ms > STALE_PENDING_MS;
}

function getStatusIndicator(row: PaymentRecord): { label: string; dotClass: string } {
  if (isStalePending(row)) {
    return { label: "Non finalisé", dotClass: "bg-muted-foreground/40" };
  }
  switch (row.status) {
    case "completed":
      return { label: "Payé", dotClass: "bg-emerald-500" };
    case "pending":
      return { label: "En cours", dotClass: "bg-amber-500" };
    case "refunded":
      return { label: "Remboursé", dotClass: "bg-sky-500" };
    case "cancelled":
      return { label: "Annulé", dotClass: "bg-muted-foreground/50" };
    default:
      return { label: "Échoué", dotClass: "bg-destructive" };
  }
}

export default function Subscription() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const returnPath =
    location.pathname === "/my-plan" ? "/my-plan" : "/subscription";
  const checkoutStateParam = searchParams.get("checkout");
  const checkoutRefParam = searchParams.get("ref");

  const [activeTab, setActiveTab] = useState<"plans" | "billing">("plans");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "semester">(
    "semester"
  );
  const [showStaleAttempts, setShowStaleAttempts] = useState(false);

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [serverProfile, setServerProfile] = useState<ServerProfileSubscription>({
    plan: "gratuit",
    plan_expires_at: null,
    plan_updated_at: null,
    credits: 0,
    displayName: "Étudiant DawJang",
  });
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const [selectedSku, setSelectedSku] = useState<PaidSku | null>(null);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);

  const [downgradeDialogOpen, setDowngradeDialogOpen] = useState(false);
  const [isDowngrading, setIsDowngrading] = useState(false);

  const [trackedPayment, setTrackedPayment] = useState<PaymentRecord | null>(
    null
  );
  const [isPollingRef, setIsPollingRef] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const confirmedToastSentRef = useRef<string | null>(null);

  const maxDiscount = useMemo(() => getMaxSemesterDiscountPercent(), []);

  const loadSubscriptionData = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setUserEmail(null);
        setServerProfile({
          plan: "gratuit",
          plan_expires_at: null,
          plan_updated_at: null,
          credits: 0,
          displayName: "Étudiant DawJang",
        });
        setPayments([]);
        return;
      }

      setUserId(user.id);
      setUserEmail(user.email ?? null);

      const [{ data: profileRow }, { data: paymentRows }] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "plan, plan_expires_at, plan_updated_at, credits, first_name, name"
          )
          .eq("id", user.id)
          .maybeSingle(),
        untypedTable("payments")
          .select(
            "id, provider, provider_transaction_id, checkout_ref, plan_code, billing_cycle, expected_amount_xof, paid_amount_xof, amount, currency, credits_granted, duration_days, status, created_at, completed_at"
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

      setServerProfile({
        plan: profileRow?.plan || "gratuit",
        plan_expires_at: profileRow?.plan_expires_at ?? null,
        plan_updated_at: profileRow?.plan_updated_at ?? null,
        credits: Math.max(0, Number(profileRow?.credits ?? 0) || 0),
        displayName:
          profileRow?.first_name ||
          profileRow?.name ||
          user.email?.split("@")[0] ||
          "Étudiant DawJang",
      });

      const list = Array.isArray(paymentRows)
        ? (paymentRows as PaymentRecord[])
        : [];
      setPayments(list);

      if (checkoutRefParam) {
        const matched =
          list.find((p) => p.checkout_ref === checkoutRefParam) ?? null;
        if (matched) setTrackedPayment(matched);
      }

      void syncUserProfileWithBackend();
    } catch (err) {
      console.error("Erreur chargement souscription:", err);
    } finally {
      setLoading(false);
    }
  }, [checkoutRefParam]);

  useEffect(() => {
    void loadSubscriptionData();
  }, [loadSubscriptionData]);

  // Ouvre automatiquement le modal si retour depuis /auth?next=/subscription&sku=...
  useEffect(() => {
    if (loading || !userId) return;
    const skuParam = searchParams.get("sku");
    if (!skuParam || !isPaidSku(skuParam)) return;

    if (skuParam.endsWith("_monthly")) setBillingCycle("monthly");
    if (skuParam.endsWith("_semester")) setBillingCycle("semester");
    setSelectedSku(skuParam);
    setCheckoutModalOpen(true);

    const next = new URLSearchParams(searchParams);
    next.delete("sku");
    setSearchParams(next, { replace: true });
  }, [loading, userId, searchParams, setSearchParams]);

  const handleTrackedPaymentUpdate = useCallback(
    async (record: PaymentRecord) => {
      setTrackedPayment(record);
      if (
        record.status === "completed" &&
        confirmedToastSentRef.current !== record.id
      ) {
        confirmedToastSentRef.current = record.id;
        setIsPollingRef(false);
        setPollTimedOut(false);
        await loadSubscriptionData();
        window.dispatchEvent(new CustomEvent("hippocampus_plan_updated"));
        notify.success(
          "Paiement confirmé",
          `${formatPlanDisplayName(record.plan_code)} est actif sur votre compte.`
        );
      } else if (
        record.status === "failed" ||
        record.status === "cancelled" ||
        record.status === "refunded"
      ) {
        setIsPollingRef(false);
      }
    },
    [loadSubscriptionData]
  );

  // Realtime + polling de secours sur ?checkout=success&ref=...
  useEffect(() => {
    if (checkoutStateParam !== "success" || !checkoutRefParam || !userId) {
      return;
    }

    let cancelled = false;
    setIsPollingRef(true);
    setPollTimedOut(false);

    const fetchRefStatus = async (): Promise<boolean> => {
      const { data } = await untypedTable("payments")
        .select(
          "id, provider, provider_transaction_id, checkout_ref, plan_code, billing_cycle, expected_amount_xof, paid_amount_xof, amount, currency, credits_granted, duration_days, status, created_at, completed_at"
        )
        .eq("checkout_ref", checkoutRefParam)
        .eq("user_id", userId)
        .maybeSingle();

      if (cancelled || !data) return false;
      const row = data as PaymentRecord;
      await handleTrackedPaymentUpdate(row);
      return (
        row.status === "completed" ||
        row.status === "failed" ||
        row.status === "cancelled"
      );
    };

    void fetchRefStatus();

    const channel = supabase
      .channel(`payment-ref-${checkoutRefParam}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "payments",
          filter: `checkout_ref=eq.${checkoutRefParam}`,
        },
        (payload) => {
          const updated = payload.new as PaymentRecord;
          if (updated) void handleTrackedPaymentUpdate(updated);
        }
      )
      .subscribe();

    const startedAt = Date.now();
    const intervalId = window.setInterval(async () => {
      if (cancelled) return;
      const terminal = await fetchRefStatus();
      if (terminal) {
        window.clearInterval(intervalId);
        return;
      }
      if (Date.now() - startedAt >= 45_000) {
        window.clearInterval(intervalId);
        if (!cancelled) {
          setIsPollingRef(false);
          setPollTimedOut(true);
        }
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      void supabase.removeChannel(channel);
    };
  }, [
    checkoutStateParam,
    checkoutRefParam,
    userId,
    handleTrackedPaymentUpdate,
  ]);

  const badge = useMemo(
    () =>
      resolveUserPlanBadge(
        null,
        serverProfile.plan,
        serverProfile.plan_expires_at
      ),
    [serverProfile.plan, serverProfile.plan_expires_at]
  );

  const isPaidActive = badge.tier !== "STD";
  const currentRank = TIER_RANK[badge.tier];

  const daysRemaining = useMemo(() => {
    if (!isPaidActive || !serverProfile.plan_expires_at) return 0;
    const diff =
      new Date(serverProfile.plan_expires_at).getTime() - Date.now();
    return diff > 0 ? Math.ceil(diff / 86_400_000) : 0;
  }, [isPaidActive, serverProfile.plan_expires_at]);

  const activePlanLabel = useMemo(() => {
    if (badge.tier === "MAJOR") return "Plan Napoléon";
    if (badge.tier === "PRO") return "Plan Taoïste";
    return "Plan Initié";
  }, [badge.tier]);

  // Seuls les essais pending expirés (> 60 min) sont masqués par défaut ; les annulations explicites restent visibles
  const visibleDefaultPayments = useMemo(
    () => payments.filter((p) => !isStalePending(p)),
    [payments]
  );

  const hiddenStaleCount = payments.length - visibleDefaultPayments.length;
  const displayedPayments = showStaleAttempts
    ? payments
    : visibleDefaultPayments;

  const handleOpenCheckout = (sku: PaidSku) => {
    if (!userId) {
      navigate(
        `/auth?next=${encodeURIComponent(returnPath)}&sku=${encodeURIComponent(sku)}`
      );
      return;
    }
    setSelectedSku(sku);
    setCheckoutModalOpen(true);
  };

  const handleConfirmDowngrade = async () => {
    if (!userId) return;
    setIsDowngrading(true);
    try {
      const { error } = await supabase.rpc("cancel_user_subscription" as never, {
        p_user_id: userId,
      } as never);
      if (error) throw error;

      setDowngradeDialogOpen(false);
      await loadSubscriptionData();
      window.dispatchEvent(new CustomEvent("hippocampus_plan_updated"));
      notify.info(
        "Retour au Plan Initié",
        "Vos cours, synthèses et QCM restent intégralement conservés."
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Impossible de modifier le plan.";
      notify.error("Action interrompue", msg);
    } finally {
      setIsDowngrading(false);
    }
  };

  const handleOpenReceipt = (payment: PaymentRecord) => {
    const res = openOfficialReceipt(payment, {
      displayName: serverProfile.displayName,
      email: userEmail,
    });
    if (!res) return;
    notify.success(
      res.mode === "print" ? "Reçu prêt" : "Reçu enregistré",
      `Référence ${res.reference}`
    );
  };

  const dismissCheckoutBanner = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("checkout");
    next.delete("ref");
    setSearchParams(next, { replace: true });
    setTrackedPayment(null);
  };

  return (
    <div className="max-w-[980px] mx-auto px-2 sm:px-4 pb-24 text-foreground">
      {/* 1. LIGNE DE STATUT ARCHITECTURALE */}
      <header className="pt-2 pb-7 border-b border-border flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-display text-[26px] sm:text-[30px] font-semibold tracking-tight leading-none">
            Abonnement
          </h1>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Options de facturation"
                className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-lg p-1">
              <DropdownMenuItem
                onClick={() => void loadSubscriptionData()}
                className="cursor-pointer rounded-md text-[13px]"
              >
                Actualiser le statut
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => navigate("/refund")}
                className="cursor-pointer rounded-md text-[13px]"
              >
                Politique de remboursement
              </DropdownMenuItem>
              {isPaidActive && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setDowngradeDialogOpen(true)}
                    className="cursor-pointer rounded-md text-[13px] text-destructive focus:text-destructive"
                  >
                    Revenir au Plan Initié
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-8">
          <div className="space-y-1 min-w-0">
            <span className="text-[11px] sm:text-[12px] text-muted-foreground block truncate">
              Formule actuelle
            </span>
            {loading ? (
              <div className="h-5 w-24 sm:w-36 rounded bg-secondary animate-pulse" />
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
                <span className="text-[13px] sm:text-[15px] font-semibold tracking-tight truncate">
                  {activePlanLabel}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] sm:text-[12px] text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      isPaidActive ? "bg-emerald-500" : "bg-muted-foreground/40"
                    )}
                  />
                  {isPaidActive ? "Actif" : "Gratuit"}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1 min-w-0">
            <span className="text-[11px] sm:text-[12px] text-muted-foreground block truncate">
              Échéance
            </span>
            {loading ? (
              <div className="h-5 w-24 sm:w-40 rounded bg-secondary animate-pulse" />
            ) : (
              <p className="text-[13px] sm:text-[15px] font-medium tabular-nums">
                {isPaidActive ? (
                  <>
                    {formatDateLong(serverProfile.plan_expires_at)}{" "}
                    <span className="text-[11.5px] sm:text-[12.5px] text-muted-foreground font-normal">
                      ({daysRemaining} j)
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground font-normal">
                    Illimité
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <span className="text-[12px] text-muted-foreground block">
              Crédits IA
            </span>
            {loading ? (
              <div className="h-5 w-28 rounded bg-secondary animate-pulse" />
            ) : (
              <div className="flex items-baseline gap-3">
                <span className="text-[15px] font-semibold font-mono tabular-nums">
                  {serverProfile.credits.toLocaleString("fr-FR")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleOpenCheckout(CREDIT_PACK_OFFER.sku as PaidSku)
                  }
                  className="text-[12.5px] font-medium text-primary hover:underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                >
                  Recharger
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. BANNIÈRE DISCRÈTE DE RETOUR CHARIOW */}
      {checkoutStateParam === "success" && checkoutRefParam && (
        <div
          aria-live="polite"
          className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-4 py-3 text-[13px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            {trackedPayment?.status === "completed" ? (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
              />
            ) : trackedPayment?.status === "failed" ||
              trackedPayment?.status === "cancelled" ? (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-destructive shrink-0"
              />
            ) : (
              <Loader2
                aria-hidden="true"
                className="h-3.5 w-3.5 text-primary animate-spin shrink-0"
              />
            )}
            <p className="text-foreground truncate">
              {trackedPayment?.status === "completed"
                ? `Paiement confirmé — ${formatPlanDisplayName(trackedPayment.plan_code)} activé.`
                : trackedPayment?.status === "failed" ||
                  trackedPayment?.status === "cancelled"
                ? "Le règlement n'a pas été finalisé."
                : pollTimedOut
                ? "Confirmation en attente de l'opérateur — actualisez dans un instant."
                : "Vérification de votre règlement auprès de Chariow…"}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {trackedPayment?.status === "completed" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleOpenReceipt(trackedPayment)}
                className="h-9 sm:h-8 rounded-md px-3 text-[12px]"
              >
                Reçu PDF
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPollingRef && !pollTimedOut}
                onClick={() => void loadSubscriptionData()}
                className="h-9 sm:h-8 rounded-md px-3 text-[12px]"
              >
                Actualiser
              </Button>
            )}
            <button
              type="button"
              aria-label="Fermer"
              onClick={dismissCheckoutBanner}
              className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {checkoutStateParam === "cancelled" && (
        <div className="mt-6 flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3 text-[13px] text-muted-foreground">
          <span>Paiement annulé — aucun montant n'a été débité.</span>
          <button
            type="button"
            onClick={dismissCheckoutBanner}
            className="text-foreground hover:underline underline-offset-4 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
          >
            Fermer
          </button>
        </div>
      )}

      {/* 3. ONGLETS SOULIGNÉS (FORMULES | FACTURATION) */}
      <div className="mt-6 border-b border-border flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Sections abonnement"
          className="flex items-center gap-6 -mb-px"
        >
          <button
            id="tab-plans"
            type="button"
            role="tab"
            aria-selected={activeTab === "plans"}
            aria-controls="panel-plans"
            onClick={() => setActiveTab("plans")}
            className={cn(
              "min-h-[44px] sm:min-h-0 pb-3 pt-1 text-[13.5px] font-medium border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeTab === "plans"
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            Formules
          </button>
          <button
            id="tab-billing"
            type="button"
            role="tab"
            aria-selected={activeTab === "billing"}
            aria-controls="panel-billing"
            onClick={() => setActiveTab("billing")}
            className={cn(
              "min-h-[44px] sm:min-h-0 pb-3 pt-1 text-[13.5px] font-medium border-b-2 transition-colors inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeTab === "billing"
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <span>Facturation</span>
            {visibleDefaultPayments.length > 0 && (
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {visibleDefaultPayments.length}
              </span>
            )}
          </button>
        </div>

        {activeTab === "plans" && (
          <div
            role="tablist"
            aria-label="Cycle de facturation"
            className="inline-flex items-center rounded-md bg-secondary/70 p-0.5 mb-2 text-[12px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === "monthly"}
              onClick={() => setBillingCycle("monthly")}
              className={cn(
                "min-h-[36px] sm:min-h-0 rounded-[5px] px-3 py-1.5 sm:px-2.5 sm:py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                billingCycle === "monthly"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Mensuel
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === "semester"}
              onClick={() => setBillingCycle("semester")}
              className={cn(
                "min-h-[36px] sm:min-h-0 rounded-[5px] px-3 py-1.5 sm:px-2.5 sm:py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                billingCycle === "semester"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Semestriel{" "}
              <span className="text-primary font-mono text-[11px] ml-0.5">
                -{maxDiscount}%
              </span>
            </button>
          </div>
        )}
      </div>

      {/* 4A. ONGLET FORMULES — GRILLE ARCHITECTURALE UNIFIÉE */}
      {activeTab === "plans" && (
        <div
          id="panel-plans"
          role="tabpanel"
          aria-labelledby="tab-plans"
          className="pt-8 space-y-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-3 rounded-xl border border-border bg-card divide-y lg:divide-y-0 lg:divide-x divide-border overflow-hidden">
            {PLAN_SPECS.map((plan) => {
              const sku =
                billingCycle === "monthly" ? plan.monthlySku : plan.semesterSku;
              const offer = PRICING_CATALOG[sku];
              const isFree = offer.amountXof === 0;
              const isCurrent = Boolean(userId) && badge.tier === plan.tier;
              const isIncludedInHigher =
                Boolean(userId) && !isFree && currentRank > plan.rank;
              const savings =
                plan.code === "taoiste" || plan.code === "napoleon"
                  ? computeSemesterSavings(plan.code)
                  : null;

              const dynamicCreditLine =
                !isFree && offer.creditsGranted > 0
                  ? `${offer.creditsGranted.toLocaleString("fr-FR")} crédits IA inclus (${
                      billingCycle === "monthly" ? "mensuel" : "semestriel"
                    })`
                  : null;

              const features = dynamicCreditLine
                ? [dynamicCreditLine, ...plan.staticFeatures]
                : plan.staticFeatures;

              let ctaLabel = `Choisir ${plan.name}`;
              if (isFree) {
                ctaLabel = isCurrent ? "Formule actuelle" : "Inclus";
              } else if (isCurrent) {
                ctaLabel = `Prolonger (+${offer.durationDays} j)`;
              } else if (isIncludedInHigher) {
                ctaLabel = "Inclus dans Napoléon";
              } else if (isPaidActive && plan.rank > currentRank) {
                ctaLabel = `Passer à ${plan.name}`;
              }

              return (
                <section
                  key={plan.code}
                  className={cn(
                    "p-6 sm:p-7 flex flex-col",
                    plan.recommended && "order-first lg:order-none bg-secondary/35"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-[17px] font-semibold tracking-tight">
                      {plan.name}
                    </h2>
                    {isCurrent && (
                      <span className="text-[11.5px] font-medium text-muted-foreground">
                        Actuel
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed min-h-[38px]">
                    {plan.subtitle}
                  </p>

                  <div className="mt-5">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[30px] font-semibold tracking-tight font-mono tabular-nums leading-none">
                        {isFree ? "0" : offer.amountXof.toLocaleString("fr-FR")}
                      </span>
                      <span className="text-[13px] text-muted-foreground font-mono">
                        FCFA
                      </span>
                      {!isFree && (
                        <span className="text-[12.5px] text-muted-foreground ml-0.5">
                          / {billingCycle === "monthly" ? "mois" : "6 mois"}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-[12px] text-muted-foreground tabular-nums min-h-[18px]">
                      {isFree
                        ? "Gratuit sans carte bancaire"
                        : billingCycle === "semester" && savings
                        ? `Soit ${formatXof(savings.monthlyEquivalentXof)}/mois, économie de ${formatXof(savings.savedXof)}`
                        : `Paiement unique pour ${offer.durationDays} jours`}
                    </p>
                  </div>

                  <div className="mt-5">
                    {isFree ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={Boolean(userId)}
                        onClick={() => navigate("/auth")}
                        className="w-full h-11 sm:h-10 rounded-lg text-[13px] font-medium"
                      >
                        {ctaLabel}
                      </Button>
                    ) : isIncludedInHigher ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled
                        className="w-full h-11 sm:h-10 rounded-lg text-[13px] font-medium"
                      >
                        {ctaLabel}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant={plan.recommended ? "default" : "outline"}
                        onClick={() => handleOpenCheckout(sku as PaidSku)}
                        className={cn(
                          "w-full h-11 sm:h-10 rounded-lg text-[13px] font-medium",
                          plan.recommended
                            ? "bg-foreground text-background hover:bg-foreground/90"
                            : "hover:border-foreground/40"
                        )}
                      >
                        {ctaLabel}
                      </Button>
                    )}
                  </div>

                  <ul className="mt-6 pt-5 border-t border-border space-y-2.5 text-[13px] text-foreground/85">
                    {features.map((item) => (
                      <li key={item} className="leading-snug">
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 border-y border-border">
            <div className="space-y-0.5">
              <p className="text-[14px] font-medium text-foreground">
                Besoin de crédits supplémentaires ?
              </p>
              <p className="text-[13px] text-muted-foreground">
                Recharge ponctuelle de +{CREDIT_PACK_OFFER.creditsGranted}{" "}
                crédits IA pour {formatXof(CREDIT_PACK_OFFER.amountXof)}, sans
                modifier votre formule ni son échéance.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                handleOpenCheckout(CREDIT_PACK_OFFER.sku as PaidSku)
              }
              className="rounded-lg h-11 sm:h-9 px-4 text-[13px] font-medium shrink-0 self-start sm:self-center"
            >
              Ajouter +{CREDIT_PACK_OFFER.creditsGranted} crédits
            </Button>
          </div>

          <p className="text-[12px] text-muted-foreground flex flex-wrap items-center justify-between gap-2">
            <span>
              Sans renouvellement automatique. Wave, Orange Money, Free Money,
              Visa et Mastercard via Chariow.
            </span>
            <Link
              to="/refund"
              className="underline underline-offset-4 hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
            >
              Remboursement
            </Link>
          </p>
        </div>
      )}

      {/* 4B. ONGLET FACTURATION — GRAND LIVRE ÉPURÉ */}
      {activeTab === "billing" && (
        <div
          id="panel-billing"
          role="tabpanel"
          aria-labelledby="tab-billing"
          className="pt-6 space-y-4"
        >
          {displayedPayments.length === 0 ? (
            <div className="py-16 text-center space-y-1.5">
              <p className="text-[14px] font-medium text-foreground">
                Aucune facture pour le moment
              </p>
              <p className="text-[13px] text-muted-foreground">
                Vos paiements confirmés et reçus PDF apparaîtront ici.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border border-b border-border">
              {displayedPayments.map((row) => {
                const status = getStatusIndicator(row);
                const amount =
                  row.paid_amount_xof ??
                  row.expected_amount_xof ??
                  row.amount ??
                  0;
                const refLabel =
                  row.provider_transaction_id ||
                  row.checkout_ref ||
                  row.id.slice(0, 10);

                return (
                  <div
                    key={row.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13.5px]"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-6 min-w-0">
                      <span className="text-muted-foreground tabular-nums w-28 shrink-0 text-[13px]">
                        {formatDateShort(row.completed_at || row.created_at)}
                      </span>
                      <div className="min-w-0">
                        <span className="font-medium text-foreground block truncate">
                          {formatPlanDisplayName(row.plan_code)}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground block truncate">
                          {refLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-6 shrink-0">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            status.dotClass
                          )}
                        />
                        {status.label}
                      </span>

                      <span className="font-mono font-medium tabular-nums w-auto sm:w-28 text-right">
                        {formatXof(amount)}
                      </span>

                      <div className="w-16 text-right">
                        {row.status === "completed" ? (
                          <button
                            type="button"
                            onClick={() => handleOpenReceipt(row)}
                            className="min-h-[44px] sm:min-h-0 text-[12.5px] font-medium text-foreground underline underline-offset-4 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                          >
                            Reçu
                          </button>
                        ) : (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {hiddenStaleCount > 0 && (
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setShowStaleAttempts((prev) => !prev)}
                className="min-h-[44px] sm:min-h-0 text-[12px] text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                {showStaleAttempts
                  ? "Masquer les essais expirés"
                  : `Afficher ${hiddenStaleCount} essai${hiddenStaleCount > 1 ? "s" : ""} expiré${hiddenStaleCount > 1 ? "s" : ""}`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modal Checkout deux faces */}
      <ChariowCheckoutModal
        open={checkoutModalOpen}
        onOpenChange={setCheckoutModalOpen}
        sku={selectedSku}
        userEmail={userEmail}
        returnPath={returnPath}
        currentPlanCode={serverProfile.plan}
        currentExpiresAt={serverProfile.plan_expires_at}
      />

      {/* Dialogue de confirmation honnête */}
      <Dialog open={downgradeDialogOpen} onOpenChange={setDowngradeDialogOpen}>
        <DialogContent className="sm:max-w-[440px] rounded-xl border-border bg-background">
          <DialogHeader className="space-y-2">
            <DialogTitle className="font-display text-xl font-semibold tracking-tight">
              Revenir au Plan Initié ?
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed space-y-2">
              <span className="block">
                Votre accès est prépayé sans renouvellement automatique : vous
                ne serez pas débité à son terme.
              </span>
              {daysRemaining > 0 && (
                <span className="block text-foreground font-medium">
                  Confirmer maintenant met fin immédiatement à vos{" "}
                  {daysRemaining} {daysRemaining > 1 ? "jours" : "jour"}{" "}
                  restants sur {activePlanLabel}.
                </span>
              )}
              <span className="block">
                Tous vos cours, QCM et synthèses restent conservés.
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDowngrading}
              onClick={() => setDowngradeDialogOpen(false)}
              className="rounded-lg h-11 sm:h-9 text-[13px]"
            >
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDowngrading}
              onClick={() => void handleConfirmDowngrade()}
              className="rounded-lg h-11 sm:h-9 text-[13px]"
            >
              {isDowngrading ? "Mise à jour…" : "Confirmer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
