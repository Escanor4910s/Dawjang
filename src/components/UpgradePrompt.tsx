// src/components/UpgradePrompt.tsx
import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PlanTierIconBadge } from "@/components/UserAvatar";
import { cn } from "@/lib/utils";

export interface UpgradePromptProps {
  title?: string;
  description?: string;
  feature?: string;
  compact?: boolean;
  className?: string;
  onUpgrade?: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  requiredPlan?: string;
  featureName?: string;
}

export function UpgradePrompt({
  title,
  description,
  feature,
  compact = false,
  className,
  onUpgrade,
  isOpen,
  onClose,
  requiredPlan,
  featureName,
}: UpgradePromptProps) {
  const navigate = useNavigate();

  if (isOpen !== undefined && !isOpen) {
    return null;
  }

  const isMajor =
    requiredPlan === "pro" ||
    requiredPlan === "napoleon" ||
    requiredPlan === "major";

  const targetTier = isMajor ? "MAJOR" : "PRO";
  const targetPlanName = isMajor ? "Plan Napoléon" : "Plan Taoïste";
  const targetPriceLabel = isMajor ? "dès 6 000 FCFA" : "dès 3 500 FCFA";

  const resolvedFeature = featureName || feature;
  const effectiveTitle =
    title ||
    (resolvedFeature
      ? `Débloquez : ${resolvedFeature}`
      : `Passez au ${targetPlanName}`);
  const effectiveDescription =
    description ||
    `Cet outil est inclus dans le ${targetPlanName} (${targetPriceLabel} · sans renouvellement automatique).`;

  const perks = isMajor
    ? [
        "Jusqu'à +12 000 crédits IA (forfait semestriel)",
        "Priorité sur le moteur Sonnet 4.6 & Examens Blancs",
        "OCR Vision multi-pages & audit d'annales haute capacité",
        "Toutes les fonctionnalités du Plan Taoïste incluses",
      ]
    : [
        "Jusqu'à +4 000 crédits IA (forfait semestriel)",
        "Flashcards FSRS, Mode Examen, ECOS, Planning & Duels",
        "Constructeur QCM IA sur les 6 formats officiels",
        "Synthèses par objectifs & Professeur MOR 24h/24",
      ];

  const handleAction = () => {
    if (onClose) onClose();
    if (onUpgrade) {
      onUpgrade();
    } else {
      navigate("/subscription");
    }
  };

  const cardBody = (
    <Card
      className={cn(
        "overflow-hidden rounded-2xl border-border bg-card",
        isOpen !== undefined && "border-0 shadow-none",
        className
      )}
    >
      <CardHeader className="pb-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5">
            <PlanTierIconBadge tier={targetTier} size="md" />
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-widest text-primary">
              {targetPlanName} · {targetTier}
            </span>
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
            {targetPriceLabel}
          </span>
        </div>

        <div className="space-y-1">
          <CardTitle className="font-display text-2xl font-semibold tracking-tight">
            {effectiveTitle}
          </CardTitle>
          <CardDescription className="text-[13px] leading-relaxed">
            {effectiveDescription}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[13px]">
          {perks.map((item) => (
            <div
              key={item}
              className="flex items-start gap-2 text-foreground/85"
            >
              <Check aria-hidden="true" className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
              <span className="leading-snug">{item}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
          <span className="text-[12px] text-muted-foreground">
            Wave · Orange Money · Carte
          </span>
          <Button
            type="button"
            onClick={handleAction}
            className="rounded-xl gap-2 bg-foreground text-background hover:bg-primary hover:text-primary-foreground"
          >
            <Sparkles aria-hidden="true" className="h-4 w-4" />
            <span>Découvrir {targetPlanName}</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  if (isOpen !== undefined) {
    return (
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && onClose) onClose();
        }}
      >
        <DialogContent className="!flex flex-col gap-0 max-w-lg max-h-[90dvh] p-0 overflow-hidden rounded-2xl">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {cardBody}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleAction}
        className={cn(
          "w-full text-left group cursor-pointer rounded-xl border border-border bg-card p-3.5 flex items-center justify-between gap-3 transition-colors duration-200 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <PlanTierIconBadge tier={targetTier} size="sm" />
          <div className="min-w-0">
            <span className="text-[12.5px] font-semibold text-foreground group-hover:text-primary transition-colors block truncate">
              {resolvedFeature || targetPlanName}
            </span>
            <span className="text-[11.5px] text-muted-foreground block truncate">
              Inclus dès {targetPriceLabel} · sans engagement
            </span>
          </div>
        </div>
        <ArrowRight
          aria-hidden="true"
          className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-[color,transform] duration-200 shrink-0"
        />
      </button>
    );
  }

  return cardBody;
}

export default UpgradePrompt;
