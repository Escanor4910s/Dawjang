import React from "react";
import {
  BookOpen,
  Download,
  Eye,
  Pause,
  Play,
  Type,
} from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { isItemCorrect, type ExamSession } from "@/lib/examenBlancEngine";
import { cn } from "@/lib/utils";

interface MobileExamGridDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: ExamSession;
  answers: Record<string, string[]>;
  flaggedItemIds: Set<string>;
  revealed: boolean;
  examStats: {
    found: number;
    wrong: number;
    total: number;
    answered: number;
    remaining: number;
    pct: number;
  };
  timerRunning: boolean;
  timerFormatted: string;
  atkinsonEnabled: boolean;
  canOpenCourse: boolean;
  onSelectQuestion: (itemId: string) => void;
  onToggleTimer: () => void;
  onToggleCorrection: () => void;
  onToggleAtkinson: () => void;
  onOpenCourse?: () => void;
  onExportPdf: () => void;
  onFinishAndSave: () => void;
}

export const MobileExamGridDrawer: React.FC<MobileExamGridDrawerProps> = ({
  open,
  onOpenChange,
  session,
  answers,
  flaggedItemIds,
  revealed,
  examStats,
  timerRunning,
  timerFormatted,
  atkinsonEnabled,
  canOpenCourse,
  onSelectQuestion,
  onToggleTimer,
  onToggleCorrection,
  onToggleAtkinson,
  onOpenCourse,
  onExportPdf,
  onFinishAndSave,
}) => {
  const closeAnd = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[86dvh] rounded-t-[24px] border-border/90 bg-card pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <DrawerHeader className="border-b border-border/75 pb-3 pt-2.5 text-left">
          <div className="flex items-center justify-between gap-2">
            <DrawerTitle className="font-display text-[15px] font-semibold text-foreground">
              Grille optique
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              Navigation par question et contrôles de l&apos;épreuve blanche.
            </DrawerDescription>
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              {!session.finished && (
                <span className="rounded-md bg-secondary px-2 py-0.5 font-semibold text-foreground">
                  {timerFormatted}
                </span>
              )}
              <span className="font-semibold text-primary">
                {examStats.answered}/{examStats.total}
              </span>
            </div>
          </div>
        </DrawerHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-4">
          {/* Jauge & compteurs */}
          <div className="space-y-2 rounded-xl border border-border/80 bg-secondary/35 p-3">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/80">
              <div
                className="h-full w-full origin-left bg-primary transition-transform duration-300"
                style={{ transform: `scaleX(${examStats.pct / 100})` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px] tabular-nums">
              <div className="rounded-lg bg-card py-1.5 font-semibold text-foreground">
                {examStats.answered} rép.
              </div>
              <div className="rounded-lg bg-card py-1.5 font-semibold text-muted-foreground">
                {examStats.remaining} rest.
              </div>
              <div
                className={cn(
                  "rounded-lg bg-card py-1.5 font-semibold",
                  revealed
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground/50"
                )}
              >
                {revealed ? `✓ ${examStats.found}` : "✓ —"}
              </div>
            </div>
          </div>

          {/* Grille 6 colonnes */}
          <div className="grid grid-cols-6 gap-2">
            {session.blocks.flatMap((b) =>
              b.items.map((it) => {
                const a = answers[it.id];
                const has = Boolean(a && a.length > 0 && a[0] !== "");
                let cls = "border-border bg-background text-foreground";
                if (revealed && has && it.format !== "QNS") {
                  cls = isItemCorrect(it, a)
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-rose-600 bg-rose-600 text-white";
                } else if (has) {
                  cls = "border-foreground bg-foreground text-background";
                }
                const flagged = flaggedItemIds.has(it.id);

                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      onSelectQuestion(it.id);
                      onOpenChange(false);
                      window.setTimeout(() => {
                        if (typeof document === "undefined") return;
                        document
                          .getElementById(`q-${it.id}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }, 120);
                    }}
                    className={cn(
                      "relative flex h-10 items-center justify-center rounded-xl border font-mono text-xs font-semibold tabular-nums active:scale-95",
                      cls
                    )}
                  >
                    {it.number}
                    {flagged && (
                      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-card" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Contrôles d'épreuve */}
          <div className="grid grid-cols-2 gap-2 border-t border-border/75 pt-4">
            {!session.finished && (
              <button
                type="button"
                onClick={() => closeAnd(onToggleTimer)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background text-xs font-medium text-foreground"
              >
                {timerRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause chrono</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Reprendre</span>
                  </>
                )}
              </button>
            )}

            {!session.finished && (
              <button
                type="button"
                onClick={() => closeAnd(onToggleCorrection)}
                className={cn(
                  "flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium",
                  revealed
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-background text-foreground"
                )}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{revealed ? "Corrigé actif" : "Voir corrigé"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleAtkinson}
              className={cn(
                "flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium",
                atkinsonEnabled
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-background text-foreground"
              )}
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Police Aa+</span>
            </button>

            {revealed && canOpenCourse && onOpenCourse && (
              <button
                type="button"
                onClick={() => closeAnd(onOpenCourse)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background text-xs font-medium text-foreground"
              >
                <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Voir le cours</span>
              </button>
            )}
          </div>

          {/* Pied d'actions */}
          <div className="flex items-center gap-2 border-t border-border/75 pt-3">
            <button
              type="button"
              onClick={() => closeAnd(onExportPdf)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3.5 text-xs font-semibold text-foreground"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>

            {!session.finished && (
              <button
                type="button"
                onClick={() => closeAnd(onFinishAndSave)}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
              >
                Clôturer & Corriger la copie
              </button>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
};
