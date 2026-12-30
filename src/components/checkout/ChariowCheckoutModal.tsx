// src/components/checkout/ChariowCheckoutModal.tsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Loader2, Lock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  PRICING_CATALOG,
  computeSemesterSavings,
  formatXof,
  getCatalogOfferBySku,
  type CatalogOffer,
  type PaidSku,
} from "@/config/pricingCatalog";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeAccessToken } from "@/lib/edgeAuth";
import { notify } from "@/lib/notificationHub";
import { getSavedStudentProfile, saveStudentProfile } from "@/lib/studentProfile";
import { cn } from "@/lib/utils";

export interface ChariowCheckoutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sku: PaidSku | null;
  userEmail?: string | null;
  returnPath?: string;
  currentPlanCode?: string | null;
  currentExpiresAt?: string | null;
}

const COUNTRY_PHONE_OPTIONS = [
  { code: "SN", dial: "+221", short: "SN +221" },
  { code: "CI", dial: "+225", short: "CI +225" },
  { code: "ML", dial: "+223", short: "ML +223" },
  { code: "BF", dial: "+226", short: "BF +226" },
  { code: "TG", dial: "+228", short: "TG +228" },
  { code: "BJ", dial: "+229", short: "BJ +229" },
  { code: "GN", dial: "+224", short: "GN +224" },
  { code: "NE", dial: "+227", short: "NE +227" },
  { code: "CM", dial: "+237", short: "CM +237" },
  { code: "MR", dial: "+222", short: "MR +222" },
  { code: "MA", dial: "+212", short: "MA +212" },
  { code: "FR", dial: "+33", short: "FR +33" },
] as const;

function normalizeRank(planCode?: string | null): number {
  const n = String(planCode ?? "").trim().toLowerCase();
  if (n === "napoleon" || n === "major") return 2;
  if (n === "taoiste" || n === "pro" || n === "premium") return 1;
  return 0;
}

/**
 * Calcule la nouvelle date d'échéance affichée avant paiement, en miroir strict
 * de la règle serveur `activate_chariow_payment` (prolongation sur même palier,
 * redémarrage immédiat sur upgrade, inchangé sur pack de crédits).
 */
export function computeCheckoutTransitionInfo(
  offer: CatalogOffer | null,
  currentPlanCode?: string | null,
  currentExpiresAt?: string | null,
  nowMs: number = Date.now()
): { expiryLabel: string; note: string | null; targetMs: number | null } {
  if (!offer || offer.durationDays <= 0) {
    return {
      expiryLabel: "Échéance inchangée",
      note: null,
      targetMs: null,
    };
  }

  const activeExpMs = currentExpiresAt
    ? new Date(currentExpiresAt).getTime()
    : NaN;
  const hasActivePaid = !Number.isNaN(activeExpMs) && activeExpMs > nowMs;
  const oldRank = hasActivePaid ? normalizeRank(currentPlanCode) : 0;
  const newRank = normalizeRank(offer.planCode);

  let baseMs = nowMs;
  let note: string | null = null;

  if (hasActivePaid && oldRank === newRank) {
    baseMs = activeExpMs;
    note = `Prolongation : +${offer.durationDays} jours ajoutés à la suite de votre échéance actuelle.`;
  } else if (hasActivePaid && newRank > oldRank) {
    note = `Passage immédiat au ${offer.shortName} pour ${offer.durationDays} jours à compter d'aujourd'hui (vos crédits IA s'additionnent).`;
  }

  const targetMs = baseMs + offer.durationDays * 86_400_000;
  const target = new Date(targetMs);
  return {
    expiryLabel: target.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    note,
    targetMs,
  };
}

function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: "", last: "" };
  if (parts.length === 1) return { first: parts[0], last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

function stripCountryDial(rawPhone: string): {
  countryCode: string;
  localNumber: string;
} {
  const digits = rawPhone.trim().replace(/\D/g, "");
  for (const opt of COUNTRY_PHONE_OPTIONS) {
    const dialDigits = opt.dial.replace("+", "");
    if (digits.startsWith(dialDigits) && digits.length > dialDigits.length) {
      return {
        countryCode: opt.code,
        localNumber: digits.slice(dialDigits.length),
      };
    }
  }
  return { countryCode: "SN", localNumber: digits };
}

export function ChariowCheckoutModal({
  open,
  onOpenChange,
  sku,
  userEmail,
  returnPath = "/subscription",
  currentPlanCode,
  currentExpiresAt,
}: ChariowCheckoutModalProps) {
  const navigate = useNavigate();

  // Bascule Mensuel <-> Semestriel intégrée directement dans la face gauche
  const [activeSku, setActiveSku] = useState<PaidSku | null>(sku);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [countryCode, setCountryCode] = useState("SN");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [resolvedEmail, setResolvedEmail] = useState(userEmail ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setActiveSku(sku);
  }, [sku, open]);

  useEffect(() => {
    if (!open) {
      setErrorMessage(null);
      setIsSubmitting(false);
      return;
    }

    const saved = getSavedStudentProfile();
    const { first, last } = splitName(saved.fullName || "");
    const { countryCode: detectedCountry, localNumber } = stripCountryDial(
      saved.phone || ""
    );

    setFirstName((prev) => prev || first);
    setLastName((prev) => prev || last);
    setCountryCode(detectedCountry);
    setPhoneNumber((prev) => prev || localNumber);

    if (userEmail) {
      setResolvedEmail(userEmail);
    } else {
      void supabase.auth.getUser().then(({ data: { user } }) => {
        if (user?.email) setResolvedEmail(user.email);
        const metaName =
          (user?.user_metadata?.full_name as string | undefined) ||
          (user?.user_metadata?.name as string | undefined) ||
          "";
        if (metaName) {
          const split = splitName(metaName);
          setFirstName((prev) => prev || split.first);
          setLastName((prev) => prev || split.last);
        }
      });
    }
  }, [open, userEmail]);

  const offer = useMemo(() => getCatalogOfferBySku(activeSku), [activeSku]);

  const pairedPlanCycle = useMemo(() => {
    if (!offer) return null;
    if (offer.planCode !== "taoiste" && offer.planCode !== "napoleon") {
      return null;
    }
    const monthlySku = `${offer.planCode}_monthly` as PaidSku;
    const semesterSku = `${offer.planCode}_semester` as PaidSku;
    const savings = computeSemesterSavings(offer.planCode);
    return {
      isSemester: offer.billingCycle === "semester",
      monthlySku,
      semesterSku,
      monthlyAmount: PRICING_CATALOG[monthlySku].amountXof,
      semesterAmount: PRICING_CATALOG[semesterSku].amountXof,
      savings,
    };
  }, [offer]);

  const transition = useMemo(
    () => computeCheckoutTransitionInfo(offer, currentPlanCode, currentExpiresAt),
    [offer, currentPlanCode, currentExpiresAt]
  );

  if (!offer || offer.sku === "gratuit") {
    return null;
  }

  const handleProceedToChariow = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const digitsPhone = phoneNumber.replace(/\D/g, "");

    if (!cleanFirst || !cleanLast) {
      setErrorMessage("Renseignez votre prénom et votre nom.");
      return;
    }
    if (digitsPhone.length < 6 || digitsPhone.length > 15) {
      setErrorMessage("Numéro de téléphone invalide (chiffres uniquement).");
      return;
    }

    setIsSubmitting(true);
    try {
      const token = await getEdgeAccessToken();
      if (!token) {
        onOpenChange(false);
        navigate(
          `/auth?next=${encodeURIComponent(returnPath)}&sku=${encodeURIComponent(offer.sku)}`
        );
        return;
      }

      const currentProfile = getSavedStudentProfile();
      const dial =
        COUNTRY_PHONE_OPTIONS.find((c) => c.code === countryCode)?.dial ?? "+221";
      saveStudentProfile({
        ...currentProfile,
        fullName: `${cleanFirst} ${cleanLast}`.trim(),
        phone: `${dial} ${digitsPhone}`,
      });

      const { data, error } = await supabase.functions.invoke(
        "create-chariow-checkout",
        {
          headers: { Authorization: `Bearer ${token}` },
          body: {
            sku: offer.sku,
            returnPath,
            firstName: cleanFirst,
            lastName: cleanLast,
            phoneNumber: digitsPhone,
            phoneCountryCode: countryCode,
          },
        }
      );

      if (error) {
        let serverMessage = "Impossible d'initialiser le paiement Chariow.";
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === "function") {
          const payload = await ctx.json().catch(() => null);
          if (payload && typeof payload.error === "string") {
            serverMessage = payload.error;
          }
        } else if (typeof error.message === "string" && error.message) {
          serverMessage = error.message;
        }
        setErrorMessage(serverMessage);
        notify.error("Paiement non initialisé", serverMessage);
        setIsSubmitting(false);
        return;
      }

      const checkoutUrl =
        data && typeof data.checkoutUrl === "string" ? data.checkoutUrl : null;
      if (!checkoutUrl || !checkoutUrl.startsWith("https://")) {
        const msg =
          (data && typeof data.error === "string" && data.error) ||
          "Aucune URL de paiement reçue depuis Chariow.";
        setErrorMessage(msg);
        notify.error("Erreur Chariow", msg);
        setIsSubmitting(false);
        return;
      }

      window.location.assign(checkoutUrl);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erreur réseau lors de la connexion à Chariow.";
      setErrorMessage(msg);
      notify.error("Erreur paiement", msg);
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-mobile-sheet="true"
        className="!flex flex-col gap-0 p-0 fixed left-0 sm:left-[50%] top-auto sm:top-[50%] bottom-0 sm:bottom-auto translate-x-0 sm:translate-x-[-50%] translate-y-0 sm:translate-y-[-50%] w-full sm:w-[calc(100vw-3rem)] sm:max-w-[820px] max-h-[92dvh] sm:max-h-[90dvh] overflow-hidden border-border bg-background text-foreground rounded-t-[24px] rounded-b-none sm:rounded-2xl shadow-2xl"
      >
        <DialogTitle className="sr-only">
          Finaliser la commande — {offer.name}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Récapitulatif de votre commande et coordonnées avant redirection vers
          la page sécurisée Chariow.
        </DialogDescription>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-1 md:grid-cols-12 md:min-h-[480px]">
            {/* FACE GAUCHE : RÉCAPITULATIF DE COMMANDE */}
            <aside className="md:col-span-5 bg-secondary/60 dark:bg-secondary/40 p-4 sm:p-8 border-b md:border-b-0 md:border-r border-border flex flex-col justify-between gap-4 sm:gap-6">
              <div className="space-y-3 sm:space-y-6">
                <span className="text-[13px] font-medium text-muted-foreground block">
                  DawJang
                </span>

                <div className="space-y-1">
                  <p className="text-[12.5px] text-muted-foreground">
                    {offer.shortName}
                  </p>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[26px] sm:text-[36px] font-semibold tracking-tight font-mono tabular-nums leading-none text-foreground">
                      {offer.amountXof.toLocaleString("fr-FR")}
                    </span>
                    <span className="text-[14px] font-mono text-muted-foreground">
                      FCFA
                    </span>
                  </div>
                  <p className="text-[12px] text-muted-foreground">
                    {offer.durationDays > 0
                      ? `Pour ${offer.durationDays} jours, paiement unique`
                      : "Recharge ponctuelle, paiement unique"}
                  </p>
                </div>

                {pairedPlanCycle && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pairedPlanCycle.isSemester}
                    onClick={() =>
                      setActiveSku(
                        pairedPlanCycle.isSemester
                          ? pairedPlanCycle.monthlySku
                          : pairedPlanCycle.semesterSku
                      )
                    }
                    className={cn(
                      "w-full min-h-[44px] rounded-lg border px-3 py-2.5 text-left transition-colors flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      pairedPlanCycle.isSemester
                        ? "border-foreground/20 bg-background/85"
                        : "border-border bg-background/50 hover:border-foreground/30"
                    )}
                  >
                    <div className="min-w-0">
                      <span className="text-[12.5px] font-medium text-foreground block">
                        {pairedPlanCycle.isSemester
                          ? `Semestriel actif (-${pairedPlanCycle.savings.discountPercent}%)`
                          : `Passer au semestriel (-${pairedPlanCycle.savings.discountPercent}%)`}
                      </span>
                      <span className="text-[11.5px] text-muted-foreground block tabular-nums">
                        {pairedPlanCycle.isSemester
                          ? `Économie de ${formatXof(pairedPlanCycle.savings.savedXof)} — revenir au mensuel`
                          : `${formatXof(pairedPlanCycle.savings.monthlyEquivalentXof)}/mois au lieu de ${formatXof(pairedPlanCycle.monthlyAmount)}`}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                        pairedPlanCycle.isSemester
                          ? "bg-foreground"
                          : "bg-muted-foreground/30"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-block h-3.5 w-3.5 rounded-full bg-background transition-transform",
                          pairedPlanCycle.isSemester
                            ? "translate-x-[18px]"
                            : "translate-x-[3px]"
                        )}
                      />
                    </span>
                  </button>
                )}

                <div className="space-y-3 pt-4 border-t border-border text-[13px]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-medium text-foreground block">
                        {offer.shortName}
                      </span>
                      <span className="text-[12px] text-muted-foreground tabular-nums">
                        +{offer.creditsGranted.toLocaleString("fr-FR")} crédits IA
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-foreground shrink-0">
                      {formatXof(offer.amountXof)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-[12.5px]">
                    <span className="text-muted-foreground">Échéance</span>
                    <span className="font-medium text-foreground tabular-nums text-right">
                      {transition.expiryLabel}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-border flex items-baseline justify-between gap-3">
                    <span className="font-medium text-foreground">
                      Total à régler
                    </span>
                    <span className="text-[15px] font-semibold font-mono tabular-nums text-foreground">
                      {formatXof(offer.amountXof)}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-[11.5px] text-muted-foreground leading-relaxed">
                {transition.note ||
                  "Sans renouvellement automatique. Votre accès reste actif jusqu'à l'échéance indiquée."}
              </p>
            </aside>

            {/* FACE DROITE : COORDONNÉES & REDIRECTION */}
            <form
              onSubmit={handleProceedToChariow}
              className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-background"
            >
              <div className="space-y-5">
                <div className="pr-8">
                  <h2 className="font-display text-[17px] font-semibold tracking-tight text-foreground">
                    Vos coordonnées
                  </h2>
                  <p className="text-[12.5px] text-muted-foreground mt-0.5">
                    Pré-remplies sur la page de règlement Chariow pour finaliser
                    plus vite.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-foreground/80 block">
                    E-mail du compte
                  </span>
                  <div className="h-11 sm:h-10 rounded-lg border border-border bg-secondary/40 px-3 flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
                    <span className="truncate">
                      {resolvedEmail || "Session connectée"}
                    </span>
                    <Lock
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 opacity-60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-first-name"
                      className="text-[12px] font-medium text-foreground/80 block"
                    >
                      Prénom
                    </label>
                    <input
                      id="checkout-first-name"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Prénom"
                      maxLength={50}
                      required
                      className="w-full h-11 sm:h-10 rounded-lg border border-input bg-background px-3 text-[13.5px] text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-foreground/50 transition-shadow"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-last-name"
                      className="text-[12px] font-medium text-foreground/80 block"
                    >
                      Nom
                    </label>
                    <input
                      id="checkout-last-name"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Nom"
                      maxLength={50}
                      required
                      className="w-full h-11 sm:h-10 rounded-lg border border-input bg-background px-3 text-[13.5px] text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-foreground/50 transition-shadow"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-phone"
                    className="text-[12px] font-medium text-foreground/80 block"
                  >
                    Numéro de téléphone
                  </label>
                  <div className="flex items-center h-11 sm:h-10 rounded-lg border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:border-foreground/50 transition-shadow">
                    <select
                      id="chariow-checkout-country-code"
                      name="countryCode"
                      aria-label="Indicatif pays"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="h-full bg-transparent pl-3 pr-2 text-[12.5px] font-mono text-foreground border-r border-border focus:outline-none shrink-0"
                    >
                      {COUNTRY_PHONE_OPTIONS.map((c) => (
                        <option
                          key={c.code}
                          value={c.code}
                          className="bg-background text-foreground"
                        >
                          {c.short}
                        </option>
                      ))}
                    </select>
                    <input
                      id="checkout-phone"
                      type="tel"
                      inputMode="numeric"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="77 123 45 67"
                      required
                      className="w-full h-full bg-transparent px-3 font-mono text-[13.5px] tabular-nums text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                    />
                  </div>
                  <p className="text-[11.5px] text-muted-foreground">
                    Utilisé pour Wave, Orange Money ou Free Money sur Chariow.
                  </p>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-[12.5px] text-destructive flex items-start gap-2"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 mt-0.5"
                    />
                    <span>{errorMessage}</span>
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 -mx-6 border-t border-border/75 bg-background/95 px-6 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:pt-2 space-y-2.5">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-lg bg-foreground text-background hover:bg-foreground/90 text-[13.5px] font-medium gap-2 transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin"
                      />
                      <span>Redirection vers Chariow…</span>
                    </>
                  ) : (
                    <span>Payer {formatXof(offer.amountXof)}</span>
                  )}
                </Button>

                <p className="text-center text-[11.5px] text-muted-foreground">
                  Wave, Orange Money, Free Money, Visa et Mastercard — encaissé
                  sur Chariow.
                </p>
              </div>
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ChariowCheckoutModal;
