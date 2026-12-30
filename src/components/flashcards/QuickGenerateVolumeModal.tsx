// src/components/flashcards/QuickGenerateVolumeModal.tsx
// Modal minimaliste de génération inédite infinie sur un Track (chapitre / objectif / lentille),
// appelé depuis AngleTrackExplorer et depuis le bilan de fin de session.

import React, { useState } from "react";
import { Sparkles, Loader2, RotateCcw, AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const VOLUMES = [8, 12, 16, 24] as const;

export interface QuickGenerateTargetContext {
  courseId: string;
  lessonTitle: string;
  subject: string;
  angle: "relevance" | "objectives" | "annales";
  trackKey: string;
  targetTitle: string;
  /** Nombre de cartes déjà existantes sur ce track (pour alerte sobre anti-saturation) */
  existingTrackCount?: number;
  /** IDs des cartes notées « À revoir » sur ce même track lors de la session précédente */
  failedCardIds?: string[];
}

interface QuickGenerateVolumeModalProps {
  target: QuickGenerateTargetContext | null;
  isGenerating: boolean;
  onConfirm: (count: number, includeFailedCards: boolean) => Promise<void> | void;
  onClose: () => void;
}

export const QuickGenerateVolumeModal: React.FC<QuickGenerateVolumeModalProps> = ({
  target,
  isGenerating,
  onConfirm,
  onClose,
}) => {
  const [count, setCount] = useState<number>(12);
  const [includeFailed, setIncludeFailed] = useState<boolean>(true);

  const failedCount = target?.failedCardIds?.length || 0;
  const existingCount = target?.existingTrackCount || 0;
  const approachingSaturation = existingCount >= 24;

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[400px] rounded-2xl border border-border bg-card p-5 gap-4">
        <DialogHeader className="space-y-1">
          <DialogTitle className="font-display text-base font-semibold text-foreground">
            Nouvelles flashcards inédites
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {target ? (
              <>
                <span className="font-medium text-foreground">{target.targetTitle}</span>
                <span className="text-muted-foreground"> · {target.lessonTitle}</span>
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Sélecteur de volume épuré */}
          <div className="space-y-2">
            <span className="text-[11.5px] font-medium text-muted-foreground">
              Nombre de cartes inédites à générer
            </span>
            <div className="grid grid-cols-4 gap-2">
              {VOLUMES.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={count === n}
                  disabled={isGenerating}
                  onClick={() => setCount(n)}
                  className={cn(
                    "h-10 rounded-xl border font-mono text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    count === n
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-background text-foreground hover:border-foreground/30"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Alerte sobre si ce track est déjà très dense */}
          {approachingSaturation && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11.5px] leading-snug text-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                Ce track compte déjà <span className="font-mono font-semibold tabular-nums">{existingCount}</span>{" "}
                cartes : le moteur explorera des angles avancés (cas concrets, duels, seuils).
              </span>
            </div>
          )}

          {/* Réinjection optionnelle des erreurs de la session précédente */}
          {failedCount > 0 && (
            <button
              type="button"
              role="switch"
              aria-checked={includeFailed}
              disabled={isGenerating}
              onClick={() => setIncludeFailed((v) => !v)}
              className={cn(
                "flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                includeFailed
                  ? "border-primary/40 bg-primary/[0.06] text-foreground"
                  : "border-border bg-background text-muted-foreground"
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <RotateCcw
                  className={cn("h-3.5 w-3.5 shrink-0", includeFailed && "text-primary")}
                  aria-hidden="true"
                />
                <span className="truncate">
                  Réinjecter {failedCount} carte{failedCount > 1 ? "s" : ""} à revoir dans la session
                </span>
              </div>
              <span
                className={cn(
                  "h-4 w-7 rounded-full p-0.5 transition-colors shrink-0",
                  includeFailed ? "bg-primary" : "bg-muted"
                )}
              >
                <span
                  className={cn(
                    "block h-3 w-3 rounded-full bg-background transition-transform",
                    includeFailed && "translate-x-3"
                  )}
                />
              </span>
            </button>
          )}

          {/* Action centrale */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="rounded-xl text-xs"
            >
              {isGenerating ? "Fermer" : "Annuler"}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isGenerating}
              onClick={() => void onConfirm(count, failedCount > 0 && includeFailed)}
              className="rounded-xl px-4 text-xs font-semibold gap-1.5"
            >
              {isGenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="tabular-nums">
                {isGenerating ? `Génération (${count})…` : `Générer ${count} cartes`}
              </span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
