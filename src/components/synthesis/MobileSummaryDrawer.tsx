import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  ListTree,
  PenLine,
  Printer,
  RefreshCw,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { RemHeadingEntry } from "@/components/synthesis/RemDocumentRenderer";
import { cn } from "@/lib/utils";

interface MobileSummaryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: "outline" | "options";
  title: string;
  headings: RemHeadingEntry[];
  zoomPercent: number;
  isInlineEditing: boolean;
  supportsDirectSheetFormatting: boolean;
  isReviewedToday: boolean;
  hasPart2Insights: boolean;
  isRemMode1: boolean;
  isExportingPdf: boolean;
  copied: boolean;
  onSelectHeading: (anchorId: string) => void;
  onZoomChange: (next: number) => void;
  onToggleInlineEdit: () => void;
  onMarkReviewed?: () => void;
  onExportPdf: (opts?: { includePart2?: boolean }) => void;
  onOpenPdfOptions: () => void;
  onExportWord: () => void;
  onCopyPlain: () => void;
  onRecalibrate?: () => void;
}

export const MobileSummaryDrawer: React.FC<MobileSummaryDrawerProps> = ({
  open,
  onOpenChange,
  initialTab = "outline",
  title,
  headings,
  zoomPercent,
  isInlineEditing,
  supportsDirectSheetFormatting,
  isReviewedToday,
  hasPart2Insights,
  isRemMode1,
  isExportingPdf,
  copied,
  onSelectHeading,
  onZoomChange,
  onToggleInlineEdit,
  onMarkReviewed,
  onExportPdf,
  onOpenPdfOptions,
  onExportWord,
  onCopyPlain,
  onRecalibrate,
}) => {
  const hasOutline = headings.length > 1;
  const [tab, setTab] = useState<"outline" | "options">(
    hasOutline ? initialTab : "options"
  );

  React.useEffect(() => {
    if (open) {
      setTab(hasOutline ? initialTab : "options");
    }
  }, [open, initialTab, hasOutline]);

  const closeAnd = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85dvh] rounded-t-[24px] border-border/90 bg-card pb-[calc(1.1rem+env(safe-area-inset-bottom,0px))]">
        <DrawerHeader className="border-b border-border/75 pb-3 pt-2.5 text-left space-y-2.5">
          <DrawerTitle className="truncate font-display text-[15px] font-semibold text-foreground">
            {title}
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            Plan des sections et outils d&apos;export de la synthèse.
          </DrawerDescription>

          {hasOutline && (
            <div className="grid grid-cols-2 rounded-xl border border-border bg-secondary/50 p-0.5">
              <button
                type="button"
                onClick={() => setTab("outline")}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors",
                  tab === "outline"
                    ? "bg-card text-foreground shadow-sm font-semibold"
                    : "text-muted-foreground"
                )}
              >
                <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Plan ({headings.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("options")}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors",
                  tab === "options"
                    ? "bg-card text-foreground shadow-sm font-semibold"
                    : "text-muted-foreground"
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Outils</span>
              </button>
            </div>
          )}
        </DrawerHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3.5">
          {tab === "outline" && hasOutline ? (
            <nav aria-label="Plan de la synthèse" className="space-y-1">
              {headings.map((sec) => (
                <button
                  key={sec.anchorId}
                  type="button"
                  onClick={() => closeAnd(() => onSelectHeading(sec.anchorId))}
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] text-foreground transition-colors hover:bg-secondary/60 active:scale-[0.99]"
                >
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] font-semibold text-primary tabular-nums">
                    {String(sec.index).padStart(2, "0")}
                  </span>
                  <span className="leading-snug">
                    {sec.title.replace(/^Objectif\s*\d+\s*[:.\-–—]\s*/i, "")}
                  </span>
                </button>
              ))}
            </nav>
          ) : (
            <div className="space-y-4">
              {/* Taille typographique */}
              <div className="flex items-center justify-between rounded-xl border border-border/80 bg-secondary/35 px-3.5 py-2.5">
                <span className="text-xs font-medium text-foreground">
                  Taille du texte
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={zoomPercent <= 85}
                    onClick={() => onZoomChange(Math.max(85, zoomPercent - 10))}
                    aria-label="Réduire la taille du texte"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground disabled:opacity-40"
                  >
                    <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onZoomChange(100)}
                    className="min-w-[44px] text-center font-mono text-xs font-semibold tabular-nums text-foreground"
                  >
                    {zoomPercent}%
                  </button>
                  <button
                    type="button"
                    disabled={zoomPercent >= 135}
                    onClick={() => onZoomChange(Math.min(135, zoomPercent + 10))}
                    aria-label="Augmenter la taille du texte"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground disabled:opacity-40"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Actions rapides 2 colonnes */}
              <div className="grid grid-cols-2 gap-2">
                {supportsDirectSheetFormatting && (
                  <button
                    type="button"
                    onClick={() => closeAnd(onToggleInlineEdit)}
                    className={cn(
                      "flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold active:scale-[0.98]",
                      isInlineEditing
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground"
                    )}
                  >
                    {isInlineEditing ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Terminer édition</span>
                      </>
                    ) : (
                      <>
                        <PenLine className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>Éditer sur place</span>
                      </>
                    )}
                  </button>
                )}

                {onMarkReviewed && (
                  <button
                    type="button"
                    disabled={isReviewedToday}
                    onClick={() => closeAnd(onMarkReviewed)}
                    className={cn(
                      "flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold active:scale-[0.98]",
                      isReviewedToday
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-border bg-background text-foreground"
                    )}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isReviewedToday ? "Relue" : "Relue (+15 XP)"}</span>
                  </button>
                )}
              </div>

              {/* Exports & Utilitaires */}
              <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-background">
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => closeAnd(() => onExportPdf())}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-xs font-medium text-foreground active:bg-secondary/50 disabled:opacity-50"
                >
                  <Download className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{isExportingPdf ? "Export PDF…" : "Télécharger en PDF"}</span>
                </button>

                {isRemMode1 && hasPart2Insights && (
                  <button
                    type="button"
                    onClick={() => closeAnd(() => onExportPdf({ includePart2: false }))}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-xs font-medium text-foreground active:bg-secondary/50"
                  >
                    <Download className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span>PDF Objectifs seuls (Partie 1)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => closeAnd(onOpenPdfOptions)}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-xs font-medium text-foreground active:bg-secondary/50"
                >
                  <SlidersHorizontal className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>{isRemMode1 ? "Options & Palette PDF" : "Studio PDF avancé"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => closeAnd(onExportWord)}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-xs font-medium text-foreground active:bg-secondary/50"
                >
                  <FileDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Exporter en Word (.docx)</span>
                </button>

                <button
                  type="button"
                  onClick={() => closeAnd(onCopyPlain)}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-xs font-medium text-foreground active:bg-secondary/50"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span>{copied ? "Texte copié" : "Copier le texte propre"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => closeAnd(() => window.print())}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-xs font-medium text-foreground active:bg-secondary/50"
                >
                  <Printer className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Imprimer</span>
                </button>

                {onRecalibrate && (
                  <button
                    type="button"
                    onClick={() => closeAnd(onRecalibrate)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-xs font-medium text-foreground active:bg-secondary/50"
                  >
                    <RefreshCw className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span>Recalibrer / Régénérer</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
};
