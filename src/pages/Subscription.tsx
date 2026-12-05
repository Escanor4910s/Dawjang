// src/pages/Subscription.tsx
// Cockpit d'abonnement 100 % basé sur la vérité serveur Supabase :
// - profiles (plan, plan_expires_at, credits)
// - public.payments (historique réel + confirmation Realtime/polling sur ?checkout=success&ref=...)
// - RPC public.cancel_user_subscription(p_user_id)
// Zéro simulation localStorage, zéro fausse facture, zéro champ carte bancaire.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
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
  PlanTierIconBadge,
  resolveUserPlanBadge,
  syncUserProfileWithBackend,
  type PlanBadgeTier,
} from "@/components/UserAvatar";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import {
  CREDIT_PACK_OFFER,
  PRICING_CATALOG,
  PRICING_PLAN_CARDS,
  computeSemesterSavings,
  formatPlanDisplayName,
  formatXof,
  getMaxSemesterDiscountPercent,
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

function formatDateFr(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTimeFr(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getPaymentStatusMeta(status: string): {
  label: string;
  className: string;
} {
  switch (status) {
    case "completed":
      return {
        label: "Confirmé",
        className:
          "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
      };
    case "pending":
      return {
        label: "En attente",
        className:
          "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
      };
    case "refunded":
      return {
        label: "Remboursé",
        className:
          "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300",
      };
    case "cancelled":
      return {
        label: "Annulé",
        className: "border-border bg-secondary text-muted-foreground",
      };
    default:
      return {
        label: "Échoué",
        className:
          "border-destructive/35 bg-destructive/10 text-destructive",
      };
  }
}

function formatCycleLabel(cycle?: string | null): string {
  if (cycle === "semester") return "Semestriel (180 j)";
  if (cycle === "monthly") return "Mensuel (30 j)";
  if (cycle === "yearly") return "Longue durée";
  if (cycle === "one_time") return "Recharge ponctuelle";
  return cycle || "—";
}

export default function Subscription() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const checkoutStateParam = searchParams.get("checkout");
  const checkoutRefParam = searchParams.get("ref");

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

  const [billingCycle, setBillingCycle] = useState<"monthly" | "semester">(
    "semester"
  );
  const [selectedSku, setSelectedSku] = useState<PaidSku | null>(null);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  // Suivi temps réel du retour Chariow (?checkout=success&ref=...)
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
        setLoading(false);
        return;
      }

      setUserId(user.id);
      setUserEmail(user.email ?? null);

      const [{ data: profileRow }, { data: paymentRows }] = await Promise.all([
        supabase
          .from("profiles")
          .select("plan, plan_expires_at, plan_updated_at, credits, first_name, name")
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

      const nextProfile: ServerProfileSubscription = {
        plan: profileRow?.plan || "gratuit",
        plan_expires_at: profileRow?.plan_expires_at ?? null,
        plan_updated_at: profileRow?.plan_updated_at ?? null,
        credits: Math.max(0, Number(profileRow?.credits ?? 0) || 0),
        displayName:
          profileRow?.first_name ||
          profileRow?.name ||
          user.email?.split("@")[0] ||
          "Étudiant DawJang",
      };

      setServerProfile(nextProfile);
      const list = Array.isArray(paymentRows)
        ? (paymentRows as PaymentRecord[])
        : [];
      setPayments(list);

      if (checkoutRefParam) {
        const matched = list.find((p) => p.checkout_ref === checkoutRefParam) ?? null;
        if (matched) setTrackedPayment(matched);
      }

      await syncUserProfileWithBackend();
    } catch (err) {
      console.error("Erreur chargement souscription:", err);
    } finally {
      setLoading(false);
    }
  }, [checkoutRefParam]);

  useEffect(() => {
    void loadSubscriptionData();
  }, [loadSubscriptionData]);

  // Notification unique dès confirmation serveur d'un paiement suivi par ?checkout=success&ref=...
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
          "Paiement confirmé par Chariow",
          `${formatPlanDisplayName(record.plan_code)} activé sur votre compte.`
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

  // Écoute Supabase Realtime + polling de secours toutes les 3s pendant 45s sur ?checkout=success&ref=...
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
      return row.status === "completed" || row.status === "failed" || row.status === "cancelled";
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
          if (updated) {
            void handleTrackedPaymentUpdate(updated);
          }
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
  }, [checkoutStateParam, checkoutRefParam, userId, handleTrackedPaymentUpdate]);

  const badge = useMemo(
    () =>
      resolveUserPlanBadge(
        null,
        serverProfile.plan,
        serverProfile.plan_expires_at
      ),
    [serverProfile.plan, serverProfile.plan_expires_at]
  );

  const daysRemaining = useMemo(() => {
    if (badge.tier === "STD" || !serverProfile.plan_expires_at) return 0;
    const diff =
      new Date(serverProfile.plan_expires_at).getTime() - Date.now();
    return diff > 0 ? Math.ceil(diff / 86_400_000) : 0;
  }, [badge.tier, serverProfile.plan_expires_at]);

  const activePlanLabel = useMemo(() => {
    if (badge.tier === "MAJOR") return "Plan Napoléon";
    if (badge.tier === "PRO") return "Plan Taoïste";
    return "Plan Initié";
  }, [badge.tier]);

  const isExpiredPaidPlan = useMemo(() => {
    if (!serverProfile.plan_expires_at) return false;
    const ms = new Date(serverProfile.plan_expires_at).getTime();
    return !Number.isNaN(ms) && ms <= Date.now();
  }, [serverProfile.plan_expires_at]);

  const handleOpenCheckout = (sku: PaidSku) => {
    if (!userId) {
      navigate(`/auth?next=/subscription&sku=${encodeURIComponent(sku)}`);
      return;
    }
    setSelectedSku(sku);
    setCheckoutModalOpen(true);
  };

  const handleConfirmCancelSubscription = async () => {
    if (!userId) return;
    setIsCancelling(true);
    try {
      const { error } = await supabase.rpc("cancel_user_subscription" as never, {
        p_user_id: userId,
      } as never);

      if (error) {
        throw error;
      }

      setCancelDialogOpen(false);
      await loadSubscriptionData();
      window.dispatchEvent(new CustomEvent("hippocampus_plan_updated"));
      notify.info(
        "Abonnement résilié",
        "Votre compte est repassé sur le Plan Initié (STD). Vos cours, synthèses et QCM restent intégralement conservés."
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Impossible de résilier l'abonnement pour le moment.";
      notify.error("Erreur lors de la résiliation", message);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDownloadOfficialReceipt = (payment: PaymentRecord) => {
    if (payment.status !== "completed") return;

    const amountPaid = payment.paid_amount_xof ?? payment.expected_amount_xof ?? payment.amount ?? 0;
    const reference =
      payment.provider_transaction_id || payment.checkout_ref || payment.id;

    const lines = [
      "==========================================================",
      "              REÇU OFFICIEL — DAWJANG STUDIO              ",
      "==========================================================",
      `Statut vérifié serveur : CONFIRMÉ (PAYÉ)`,
      `Référence Chariow      : ${payment.provider_transaction_id || "—"}`,
      `Référence commande     : ${payment.checkout_ref || payment.id}`,
      `Date de validation     : ${formatDateTimeFr(payment.completed_at || payment.created_at)}`,
      `Titulaire              : ${serverProfile.displayName} (${userEmail || "—"})`,
      `Formule                : ${formatPlanDisplayName(payment.plan_code)} (${formatCycleLabel(payment.billing_cycle)})`,
      `Durée créditée         : ${payment.duration_days ? `${payment.duration_days} jours` : "Recharge ponctuelle"}`,
      `Crédits IA attribués   : +${(payment.credits_granted ?? 0).toLocaleString("fr-FR")} crédits`,
      `Montant réglé          : ${formatXof(amountPaid)}`,
      `Passerelle             : Chariow (vérifié HMAC-SHA256 & API)`,
      "==========================================================",
    ].join("\n");

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `recu-dawjang-${reference.replace(/[^a-zA-Z0-9_-]/g, "")}.txt`;
    link.click();
    URL.revokeObjectURL(url);

    notify.success(
      "Reçu officiel téléchargé",
      `Justificatif de la transaction ${reference} enregistré.`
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
    <div className="max-w-6xl mx-auto space-y-9 pb-20 text-[#141312] dark:text-[#FAF8F5]">
      {/* En-tête éditorial */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[#E6E1D9] dark:border-white/10 pb-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#C96442]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>SOUSCRIPTION & FACTURATION VÉRIFIÉE SERVEUR</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight">
            Mon abonnement DawJang
          </h1>
          <p className="text-[14px] text-[#5E5B55] dark:text-white/65 max-w-2xl">
            Statut synchronisé en temps réel avec Supabase et Chariow. Aucune
            donnée de carte bancaire n'est stockée sur DawJang.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-[#DFD9CF] dark:border-white/12 bg-white dark:bg-[#191816] p-1 self-start lg:self-end">
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition-all",
              billingCycle === "monthly"
                ? "bg-[#141312] text-white dark:bg-[#FAF8F5] dark:text-[#141312]"
                : "text-[#6B6760] dark:text-white/65 hover:text-[#141312] dark:hover:text-white"
            )}
          >
            Mensuel (30 j)
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("semester")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition-all flex items-center gap-1.5",
              billingCycle === "semester"
                ? "bg-[#C96442] text-white"
                : "text-[#6B6760] dark:text-white/65 hover:text-[#141312] dark:hover:text-white"
            )}
          >
            <span>Semestriel (180 j)</span>
            <span className="rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
              -{maxDiscount}%
            </span>
          </button>
        </div>
      </header>

      {/* Bannière de retour Chariow (?checkout=success&ref=... ou ?checkout=cancelled) */}
      {checkoutStateParam === "success" && checkoutRefParam && (
        <section
          aria-live="polite"
          className={cn(
            "rounded-2xl border p-5 sm:p-6 transition-all",
            trackedPayment?.status === "completed"
              ? "border-emerald-500/40 bg-emerald-500/[0.06]"
              : trackedPayment?.status === "failed" ||
                trackedPayment?.status === "cancelled"
              ? "border-destructive/35 bg-destructive/[0.06]"
              : "border-[#C96442]/35 bg-[#C96442]/[0.05]"
          )}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              {trackedPayment?.status === "completed" ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : trackedPayment?.status === "failed" ||
                trackedPayment?.status === "cancelled" ? (
                <XCircle className="h-6 w-6 text-destructive shrink-0 mt-0.5" />
              ) : (
                <Loader2 className="h-6 w-6 text-[#C96442] animate-spin shrink-0 mt-0.5" />
              )}

              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-serif text-xl font-normal">
                    {trackedPayment?.status === "completed"
                      ? "Paiement confirmé par Chariow"
                      : trackedPayment?.status === "failed" ||
                        trackedPayment?.status === "cancelled"
                      ? "Paiement non finalisé"
                      : "Validation serveur en cours…"}
                  </h2>
                  <span className="font-mono text-[11px] rounded-md border border-border bg-background/80 px-2 py-0.5">
                    {checkoutRefParam}
                  </span>
                </div>

                <p className="text-[13px] text-[#5E5B55] dark:text-white/70 leading-relaxed">
                  {trackedPayment?.status === "completed"
                    ? `Votre formule ${formatPlanDisplayName(trackedPayment.plan_code)} est activée en base de données. Vous pouvez télécharger votre reçu officiel.`
                    : trackedPayment?.status === "failed" ||
                      trackedPayment?.status === "cancelled"
                    ? "Cette transaction n'a pas été confirmée par Chariow. Aucun abonnement n'a été activé."
                    : pollTimedOut
                    ? "La confirmation Chariow prend quelques secondes supplémentaires. Cliquez sur « Actualiser » dès réception de votre SMS/e-mail Chariow."
                    : "Nous attendons la confirmation cryptographique du webhook Chariow avant d'activer vos droits et d'émettre votre reçu officiel."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {trackedPayment?.status === "completed" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleDownloadOfficialReceipt(trackedPayment)}
                  className="rounded-xl bg-[#141312] hover:bg-[#C96442] text-white gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Télécharger le reçu</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPollingRef && !pollTimedOut}
                  onClick={() => void loadSubscriptionData()}
                  className="rounded-xl gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Actualiser</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={dismissCheckoutBanner}
                className="rounded-xl"
              >
                Fermer
              </Button>
            </div>
          </div>
        </section>
      )}

      {checkoutStateParam === "cancelled" && (
        <section className="rounded-2xl border border-[#E5E0D8] dark:border-white/12 bg-white dark:bg-[#171614] px-5 py-4 flex items-center justify-between gap-4">
          <p className="text-[13px] text-[#5E5B55] dark:text-white/70">
            Paiement annulé sur Chariow — aucun montant n'a été débité de votre
            compte.
          </p>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={dismissCheckoutBanner}
          >
            Fermer
          </Button>
        </section>
      )}

      {/* Cockpit statut serveur actuel */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl border border-[#E5E0D8] dark:border-white/12 bg-white dark:bg-[#171614] p-6 flex flex-col justify-between space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFEBE3] dark:border-white/10 pb-5">
            <div className="flex items-center gap-3.5">
              <PlanTierIconBadge tier={badge.tier} size="lg" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#C96442]">
                    EMBLÈME ACTIF · {badge.tier}
                  </span>
                  <span
                    className={cn(
                      "rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase",
                      badge.tier !== "STD"
                        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                        : isExpiredPaidPlan
                        ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                        : "border-border bg-secondary text-muted-foreground"
                    )}
                  >
                    {badge.tier !== "STD"
                      ? "Actif"
                      : isExpiredPaidPlan
                      ? "Expiré"
                      : "Gratuit"}
                  </span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl font-normal mt-0.5">
                  {loading ? "Chargement…" : activePlanLabel}
                </h2>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void loadSubscriptionData()}
              className="rounded-xl text-[12px] gap-1.5 text-muted-foreground"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              <span>Synchroniser</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-[#ECE7DF] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.02] p-4 space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#C96442]" />
                Échéance serveur
              </span>
              <span className="font-mono text-[17px] font-semibold tabular-nums block">
                {badge.tier !== "STD" && serverProfile.plan_expires_at
                  ? formatDateFr(serverProfile.plan_expires_at)
                  : "Aucune"}
              </span>
              <span className="text-[11.5px] text-muted-foreground block">
                {badge.tier !== "STD"
                  ? "Validé par Supabase"
                  : "Plan découverte gratuit"}
              </span>
            </div>

            <div className="rounded-xl border border-[#ECE7DF] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.02] p-4 space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#C96442]" />
                Validité restante
              </span>
              <span className="font-mono text-[17px] font-semibold tabular-nums block">
                {daysRemaining} {daysRemaining > 1 ? "jours" : "jour"}
              </span>
              <span className="text-[11.5px] text-muted-foreground block">
                Calculé depuis plan_expires_at
              </span>
            </div>

            <div className="rounded-xl border border-[#C96442]/30 bg-[#C96442]/[0.05] p-4 space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#C96442] font-semibold flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5" />
                Solde Crédits IA
              </span>
              <span className="font-mono text-[17px] font-semibold tabular-nums block">
                {serverProfile.credits.toLocaleString("fr-FR")} crédits
              </span>
              <span className="text-[11.5px] text-muted-foreground block">
                Solde réel en base
              </span>
            </div>
          </div>
        </div>

        {/* Panneau droit : Sécurité Chariow, Recharge rapide & Résiliation */}
        <div className="lg:col-span-5 rounded-2xl border border-[#E5E0D8] dark:border-white/12 bg-white dark:bg-[#171614] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#C96442]" />
              <h3 className="font-serif text-xl font-normal">
                Passerelle Chariow & Contrôle
              </h3>
            </div>
            <p className="text-[13px] text-[#5E5B55] dark:text-white/65 leading-relaxed">
              Chaque souscription ou recharge est encaissée sur Chariow (Wave,
              Orange Money, Free Money, Carte) puis activée automatiquement par
              webhook signé.
            </p>

            <div className="rounded-xl border border-[#ECE7DF] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.02] p-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#C96442] font-semibold block">
                  RECHARGE RAPIDE
                </span>
                <span className="text-[13px] font-semibold block">
                  {CREDIT_PACK_OFFER.name}
                </span>
                <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums">
                  {formatXof(CREDIT_PACK_OFFER.amountXof)} · +{CREDIT_PACK_OFFER.creditsGranted} crédits
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleOpenCheckout(CREDIT_PACK_OFFER.sku as PaidSku)}
                className="rounded-xl shrink-0"
              >
                Recharger
              </Button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#EFEBE3] dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate("/tarifs")}
              className="rounded-xl text-[12.5px]"
            >
              Comparer sur /tarifs
            </Button>

            {badge.tier !== "STD" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelDialogOpen(true)}
                className="rounded-xl text-[12.5px] border-destructive/40 text-destructive hover:bg-destructive/10 gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Résilier mon abonnement</span>
              </Button>
            ) : (
              <span className="font-mono text-[11px] text-muted-foreground text-right">
                Aucun engagement actif
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Choix / Prolongation des 3 plans depuis le catalogue unique */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-normal">
            Souscrire, évoluer ou prolonger ma période
          </h2>
          <p className="text-[13px] text-[#5E5B55] dark:text-white/65">
            Renouveler le même palier prolonge votre échéance actuelle. Passer
            au palier supérieur active immédiatement le nouveau forfait.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {PRICING_PLAN_CARDS.map((card) => {
            const sku =
              billingCycle === "monthly" ? card.monthlySku : card.semesterSku;
            const offer = PRICING_CATALOG[sku];
            const isCurrent = badge.tier === (card.tier as PlanBadgeTier);
            const savings =
              card.planCode === "taoiste" || card.planCode === "napoleon"
                ? computeSemesterSavings(card.planCode)
                : null;

            return (
              <div
                key={card.planCode}
                className={cn(
                  "rounded-2xl border p-6 flex flex-col justify-between space-y-5",
                  card.imperialDark
                    ? "bg-[#141312] text-[#FAF8F5] border-white/15"
                    : card.featured
                    ? "bg-white dark:bg-[#191816] border-[#C96442]"
                    : "bg-white dark:bg-[#171614] border-[#E5E0D8] dark:border-white/10"
                )}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <PlanTierIconBadge tier={card.tier} size="md" />
                      <div>
                        <span
                          className={cn(
                            "font-mono text-[9.5px] font-semibold uppercase tracking-wider block",
                            card.imperialDark
                              ? "text-amber-300"
                              : "text-[#C96442]"
                          )}
                        >
                          {card.badgeTag}
                        </span>
                        <h3 className="font-serif text-2xl font-normal">
                          {card.name}
                        </h3>
                      </div>
                    </div>

                    {isCurrent && (
                      <span
                        className={cn(
                          "rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase",
                          card.imperialDark
                            ? "border-amber-300/40 bg-amber-300/15 text-amber-300"
                            : "border-[#C96442]/35 bg-[#C96442]/12 text-[#C96442]"
                        )}
                      >
                        Actuel
                      </span>
                    )}
                  </div>

                  <div
                    className={cn(
                      "pt-3 border-t space-y-1.5",
                      card.imperialDark
                        ? "border-white/10"
                        : "border-[#EFEBE3] dark:border-white/10"
                    )}
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums">
                        {formatXof(offer.amountXof)}
                      </span>
                      <span
                        className={cn(
                          "font-mono text-[11px]",
                          card.imperialDark
                            ? "text-white/60"
                            : "text-muted-foreground"
                        )}
                      >
                        {offer.amountXof === 0
                          ? "· gratuit"
                          : billingCycle === "monthly"
                          ? "/ 30 j"
                          : "/ 180 j"}
                      </span>
                    </div>

                    {billingCycle === "semester" && savings ? (
                      <p className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                        -{savings.discountPercent}% · Économie{" "}
                        {formatXof(savings.savedXof)} · +{offer.creditsGranted.toLocaleString("fr-FR")} cr.
                      </p>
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
                          ? `+${offer.creditsGranted.toLocaleString("fr-FR")} crédits IA`
                          : "Quotas découverte quotidiens"}
                      </p>
                    )}
                  </div>

                  <ul
                    className={cn(
                      "space-y-2 pt-3 border-t text-[12.5px]",
                      card.imperialDark
                        ? "border-white/10"
                        : "border-[#EFEBE3] dark:border-white/10"
                    )}
                  >
                    {card.perks.slice(0, 4).map((perk) => (
                      <li key={perk} className="flex items-start gap-2">
                        <Check
                          className={cn(
                            "h-3.5 w-3.5 shrink-0 mt-0.5",
                            card.imperialDark
                              ? "text-amber-300"
                              : "text-[#C96442]"
                          )}
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {card.planCode === "gratuit" ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isCurrent}
                    onClick={() => setCancelDialogOpen(true)}
                    className="w-full h-10 rounded-xl text-[13px] font-semibold"
                  >
                    {isCurrent
                      ? "Formule actuelle (Gratuite)"
                      : "Revenir au Plan Initié"}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => handleOpenCheckout(sku as PaidSku)}
                    className={cn(
                      "w-full h-10 rounded-xl text-[13px] font-semibold gap-2",
                      card.imperialDark
                        ? "bg-[#C96442] hover:bg-[#b55535] text-white"
                        : "bg-[#141312] hover:bg-[#C96442] dark:bg-[#FAF8F5] dark:text-[#141312] dark:hover:bg-[#C96442] dark:hover:text-white text-white"
                    )}
                  >
                    <span>
                      {isCurrent
                        ? `Prolonger ${card.name}`
                        : `Payer via Chariow`}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Historique réel des transactions public.payments */}
      <section className="rounded-2xl border border-[#E5E0D8] dark:border-white/12 bg-white dark:bg-[#171614] overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#EFEBE3] dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Receipt className="h-4 w-4 text-[#C96442]" />
            <h2 className="font-serif text-xl font-normal">
              Historique réel des transactions
            </h2>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            Les reçus officiels sont débloqués uniquement après confirmation
            serveur (`completed`)
          </span>
        </div>

        {payments.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-[14px] font-medium text-[#141312] dark:text-white">
              Aucune transaction enregistrée pour ce compte.
            </p>
            <p className="text-[12.5px] text-muted-foreground">
              Vos futurs paiements Chariow (confirmés ou en attente)
              apparaîtront ici automatiquement.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#EFEBE3] dark:border-white/10 bg-[#FAF8F5] dark:bg-white/[0.02] font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-5">Référence / Date</th>
                  <th className="py-3 px-4">Formule</th>
                  <th className="py-3 px-4">Droits</th>
                  <th className="py-3 px-4">Montant</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-5 text-right">Reçu officiel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEBE3] dark:divide-white/8">
                {payments.map((row) => {
                  const statusMeta = getPaymentStatusMeta(row.status);
                  const displayedAmount =
                    row.paid_amount_xof ??
                    row.expected_amount_xof ??
                    row.amount ??
                    0;
                  const refLabel =
                    row.provider_transaction_id ||
                    row.checkout_ref ||
                    row.id.slice(0, 12);

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[#FAF8F5]/60 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <span className="font-mono text-[12px] font-semibold block truncate max-w-[190px]">
                          {refLabel}
                        </span>
                        <span className="text-[11.5px] text-muted-foreground">
                          {formatDateTimeFr(row.completed_at || row.created_at)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium block">
                          {formatPlanDisplayName(row.plan_code)}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {formatCycleLabel(row.billing_cycle)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[12px] tabular-nums">
                        {row.duration_days ? `${row.duration_days} j` : "—"}
                        {row.credits_granted
                          ? ` · +${row.credits_granted.toLocaleString("fr-FR")} cr.`
                          : ""}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold tabular-nums">
                        {formatXof(displayedAmount)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-semibold",
                            statusMeta.className
                          )}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {row.status === "completed" ? (
                          <button
                            type="button"
                            onClick={() => handleDownloadOfficialReceipt(row)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD6CC] dark:border-white/15 bg-background hover:border-[#C96442] hover:text-[#C96442] px-2.5 py-1 text-[11.5px] font-semibold transition-colors"
                          >
                            <Download className="h-3 w-3" />
                            <span>Reçu</span>
                          </button>
                        ) : (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modale de Checkout Chariow */}
      <ChariowCheckoutModal
        open={checkoutModalOpen}
        onOpenChange={setCheckoutModalOpen}
        sku={selectedSku}
        userEmail={userEmail}
        returnPath="/subscription"
      />

      {/* Dialogue de confirmation de résiliation (RPC cancel_user_subscription) */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-2xl border-[#E5E0D8] dark:border-white/12 bg-[#FAF8F5] dark:bg-[#141312]">
          <DialogHeader className="space-y-2">
            <DialogTitle className="flex items-center gap-2 font-serif text-2xl font-normal text-destructive">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>Résilier mon abonnement</span>
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed">
              Votre compte repassera immédiatement sur le{" "}
              <strong>Plan Initié (STD · gratuit)</strong> et votre date
              d'expiration serveur sera réinitialisée. Vos cours, synthèses, QCM
              et flashcards restent intégralement conservés.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={isCancelling}
              onClick={() => setCancelDialogOpen(false)}
              className="rounded-xl"
            >
              Conserver mon plan
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isCancelling}
              onClick={() => void handleConfirmCancelSubscription()}
              className="rounded-xl gap-2"
            >
              {isCancelling ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Résiliation…</span>
                </>
              ) : (
                <span>Confirmer la résiliation</span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
