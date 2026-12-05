// src/components/checkout/ChariowCheckoutModal.tsx
// Modale éditoriale de confirmation avant redirection vers le Checkout hébergé Chariow.
// Conformité PCI-DSS totale : aucun champ de carte bancaire ni aucune simulation locale.

import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  Calendar,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlanTierIconBadge } from "@/components/UserAvatar";
import {
  formatXof,
  getCatalogOfferBySku,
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
}

const COUNTRY_PHONE_OPTIONS = [
  { code: "SN", dial: "+221", label: "Sénégal (+221)" },
  { code: "CI", dial: "+225", label: "Côte d'Ivoire (+225)" },
  { code: "ML", dial: "+223", label: "Mali (+223)" },
  { code: "BF", dial: "+226", label: "Burkina Faso (+226)" },
  { code: "TG", dial: "+228", label: "Togo (+228)" },
  { code: "BJ", dial: "+229", label: "Bénin (+229)" },
  { code: "GN", dial: "+224", label: "Guinée (+224)" },
  { code: "NE", dial: "+227", label: "Niger (+227)" },
  { code: "CM", dial: "+237", label: "Cameroun (+237)" },
  { code: "MR", dial: "+222", label: "Mauritanie (+222)" },
  { code: "MA", dial: "+212", label: "Maroc (+212)" },
  { code: "FR", dial: "+33", label: "France (+33)" },
] as const;

const PAYMENT_RAILS = [
  "Wave",
  "Orange Money",
  "Free Money",
  "MTN / Moov",
  "Visa · Mastercard",
] as const;

function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: "", last: "" };
  if (parts.length === 1) return { first: parts[0], last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

function stripCountryDial(rawPhone: string): { countryCode: string; localNumber: string } {
  const cleaned = rawPhone.trim();
  const digits = cleaned.replace(/\D/g, "");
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
}: ChariowCheckoutModalProps) {
  const navigate = useNavigate();
  const offer = useMemo(() => getCatalogOfferBySku(sku), [sku]);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [countryCode, setCountryCode] = useState("SN");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [resolvedEmail, setResolvedEmail] = useState(userEmail ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const estimatedExpiryLabel = useMemo(() => {
    if (!offer || offer.durationDays <= 0) {
      return "Conserve votre plan & échéance actuels";
    }
    const target = new Date();
    target.setDate(target.getDate() + offer.durationDays);
    return target.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }, [offer]);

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
      setErrorMessage("Veuillez renseigner votre prénom et votre nom.");
      return;
    }
    if (digitsPhone.length < 6 || digitsPhone.length > 15) {
      setErrorMessage(
        "Numéro de téléphone invalide (saisissez uniquement les chiffres sans indicatif)."
      );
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

      // Enregistre uniquement les coordonnées de confort (jamais le plan ni les crédits)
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
          headers: {
            Authorization: `Bearer ${token}`,
          },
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
        let serverMessage =
          "Impossible d'ouvrir la session de paiement Chariow.";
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
        notify.error("Initialisation paiement interrompue", serverMessage);
        setIsSubmitting(false);
        return;
      }

      const checkoutUrl =
        data && typeof data.checkoutUrl === "string" ? data.checkoutUrl : null;
      if (!checkoutUrl || !checkoutUrl.startsWith("https://")) {
        const msg =
          (data && typeof data.error === "string" && data.error) ||
          "Aucune URL de paiement sécurisée reçue depuis Chariow.";
        setErrorMessage(msg);
        notify.error("Erreur passerelle Chariow", msg);
        setIsSubmitting(false);
        return;
      }

      notify.info(
        "Redirection vers Chariow",
        `Finalisez votre règlement de ${formatXof(offer.amountXof)} sur la page sécurisée Chariow.`
      );
      window.location.assign(checkoutUrl);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erreur réseau lors de la connexion au serveur de paiement.";
      setErrorMessage(msg);
      notify.error("Erreur paiement Chariow", msg);
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden border-[#E5E0D8] dark:border-white/12 bg-[#FAF8F5] dark:bg-[#141312] text-[#141312] dark:text-[#FAF8F5] rounded-2xl shadow-2xl">
        {/* Bandeau supérieur éditorial */}
        <div className="px-6 pt-6 pb-5 border-b border-[#E6E1D9] dark:border-white/10 bg-white/75 dark:bg-white/[0.02]">
          <DialogHeader className="space-y-2 text-left">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5">
                {offer.tier === "CREDITS" ? (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C96442]/30 bg-[#C96442]/10 text-[#C96442]">
                    <Zap className="h-4 w-4" />
                  </span>
                ) : (
                  <PlanTierIconBadge tier={offer.tier} size="md" />
                )}
                <div>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C96442] block">
                    RÉCAPITULATIF OFFICIEL · CHARIOW
                  </span>
                  <DialogTitle className="font-serif text-[22px] font-normal tracking-tight text-[#141312] dark:text-[#FAF8F5] leading-snug">
                    {offer.name}
                  </DialogTitle>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="font-mono text-[20px] font-semibold tabular-nums text-[#141312] dark:text-white block">
                  {formatXof(offer.amountXof)}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {offer.cycleLabel}
                </span>
              </div>
            </div>
            <DialogDescription className="text-[12.5px] text-[#5E5B55] dark:text-white/65 leading-relaxed">
              {offer.description}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleProceedToChariow} className="px-6 py-5 space-y-4">
          {/* Grand livre transparent (prix & droits serveur) */}
          <div className="rounded-xl border border-[#E6E1D9] dark:border-white/10 bg-white dark:bg-[#191816] divide-y divide-[#ECE7DF] dark:divide-white/8 text-[12.5px]">
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#6B6760] dark:text-white/60 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#C96442]" />
                Crédits IA inclus
              </span>
              <span className="font-mono font-semibold tabular-nums text-[#141312] dark:text-white">
                +{offer.creditsGranted.toLocaleString("fr-FR")} crédits
              </span>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#6B6760] dark:text-white/60 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#C96442]" />
                Échéance estimée
              </span>
              <span className="font-mono text-[12px] font-medium tabular-nums text-[#141312] dark:text-white text-right">
                {estimatedExpiryLabel}
              </span>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[#6B6760] dark:text-white/60">
                Compte DawJang crédité
              </span>
              <span className="font-mono text-[11.5px] text-[#141312] dark:text-white/90 truncate max-w-[230px]">
                {resolvedEmail || "Session vérifiée"}
              </span>
            </div>
          </div>

          {/* Coordonnées minimales requises par l'API Checkout Chariow (zéro carte bancaire) */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11.5px] font-medium text-[#4A4742] dark:text-white/75">
                  Prénom
                </label>
                <Input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Prénom"
                  maxLength={50}
                  required
                  className="h-9.5 rounded-lg border-[#DCD6CC] dark:border-white/15 bg-white dark:bg-[#1B1A18] text-[13px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11.5px] font-medium text-[#4A4742] dark:text-white/75">
                  Nom
                </label>
                <Input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Nom"
                  maxLength={50}
                  required
                  className="h-9.5 rounded-lg border-[#DCD6CC] dark:border-white/15 bg-white dark:bg-[#1B1A18] text-[13px]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11.5px] font-medium text-[#4A4742] dark:text-white/75">
                Téléphone (pré-rempli sur Chariow pour Wave / Mobile Money)
              </label>
              <div className="grid grid-cols-12 gap-2">
                <select
                  aria-label="Indicatif pays"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="col-span-5 h-9.5 rounded-lg border border-[#DCD6CC] dark:border-white/15 bg-white dark:bg-[#1B1A18] px-2.5 text-[12.5px] text-[#141312] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C96442]/40"
                >
                  {COUNTRY_PHONE_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <Input
                  type="tel"
                  inputMode="numeric"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="771234567"
                  required
                  className="col-span-7 h-9.5 rounded-lg border-[#DCD6CC] dark:border-white/15 bg-white dark:bg-[#1B1A18] font-mono text-[13px] tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Moyens de paiement Chariow + Garantie PCI-DSS */}
          <div className="rounded-xl border border-[#E6E1D9] dark:border-white/10 bg-[#F4F0E8]/75 dark:bg-white/[0.03] px-3.5 py-3 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {PAYMENT_RAILS.map((rail) => (
                <span
                  key={rail}
                  className="inline-flex items-center rounded-md border border-[#E2DCD2] dark:border-white/12 bg-white dark:bg-[#1A1917] px-2 py-0.5 font-mono text-[10px] font-medium text-[#3B3834] dark:text-white/80"
                >
                  {rail}
                </span>
              ))}
            </div>
            <p className="text-[11.5px] text-[#5E5B55] dark:text-white/65 flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="h-3.5 w-3.5 text-[#C96442] shrink-0 mt-0.5" />
              <span>
                Redirection sécurisée vers Chariow :{" "}
                <strong className="font-semibold text-[#141312] dark:text-white">
                  0 donnée bancaire saisie ou stockée sur DawJang
                </strong>
                . Activation automatique dès validation du webhook serveur.
              </span>
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-[12px] text-destructive flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <DialogFooter className="pt-1 flex-col-reverse sm:flex-row gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-[13px]"
            >
              Annuler
            </Button>

            <Button
              type="submit"
              disabled={isSubmitting}
              className={cn(
                "rounded-xl h-11 px-5 text-[13.5px] font-semibold gap-2 transition-all",
                "bg-[#141312] hover:bg-[#C96442] dark:bg-[#C96442] dark:hover:bg-[#b55535] text-white"
              )}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Préparation Chariow…</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Procéder au paiement sécurisé via Chariow</span>
                  <ArrowUpRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default ChariowCheckoutModal;
