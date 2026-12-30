import React, { useState } from "react";
import type { QuizSeriesSession } from "@/types/quiz";
import {
  formatCountdown,
  getEffectivePickedLetters,
  isLockedProgressiveStep,
  scrollAppToTop,
} from "@/lib/qcmConstructeurHelpers";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  ArrowRight,
  Download,
  LayoutList,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Square,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface MobilePassationDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  series: QuizSeriesSession;
  safeIdx: number;
  displayedCompletedCount: number;
  totalQuestions: number;
  accuracyPct: number;
  hasAnsweredAny: boolean;
  examMode: boolean;
  examSecondsLeft: number | null;
  passationLayout: "focused" | "list";
  canAppendMore: boolean;
  hasNextChapter: boolean;
  nextChapterLabel?: string;
  isGenerating: boolean;
  spin5?: boolean;
  spin10?: boolean;
  spinNextPart?: boolean;
  dis5?: boolean;
  dis10?: boolean;
  disNextPart?: boolean;
  isExportingPdf: boolean;
  onJumpToQuestion: (idx: number) => void;
  onLayoutChange: (layout: "focused" | "list") => void;
  onToggleExamMode: (nextExam: boolean) => void;
  onAppendQuestions: (count: number) => void;
  onAdvanceNextChapter?: () => void;
  onExportPdf: () => void;
  onResetSeries: () => void;
  onFinishSeries: () => void;
}

export const MobilePassationDrawer: React.FC<MobilePassationDrawerProps> = ({
  open,
  onOpenChange,
  series,
  safeIdx,
  displayedCompletedCount,
  totalQuestions,
  accuracyPct,
  hasAnsweredAny,
  examMode,
  examSecondsLeft,
  passationLayout,
  canAppendMore,
  hasNextChapter,
  nextChapterLabel,
  isGenerating,
  spin5,
  spin10,
  spinNextPart,
  dis5,
  dis10,
  disNextPart,
  isExportingPdf,
  onJumpToQuestion,
  onLayoutChange,
  onToggleExamMode,
  onAppendQuestions,
  onAdvanceNextChapter,
  onExportPdf,
  onResetSeries,
  onFinishSeries,
}) => {
  const [confirmExitExam, setConfirmExitExam] = useState(false);

  const closeAnd = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirmExitExam(false);
        onOpenChange(next);
      }}
    >
      <DrawerContent className="max-h-[86dvh] rounded-t-[24px] border-border/90 bg-card pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <DrawerHeader className="border-b border-border/75 pb-3 pt-2.5 text-left">
          <div className="flex items-center justify-between gap-2">
            <DrawerTitle className="truncate font-display text-[15px] font-semibold text-foreground">
              {series.displayTitle}
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              Grille de navigation et paramètres de passation QCM.
            </DrawerDescription>
            <div className="flex shrink-0 items-center gap-2 font-mono-metric text-xs tabular-nums">
              {examMode && examSecondsLeft !== null && (
                <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                  <Timer className="h-3 w-3" aria-hidden="true" />
                  {formatCountdown(examSecondsLeft)}
                </span>
              )}
              <span className="text-muted-foreground">
                {displayedCompletedCount}/{totalQuestions}
              </span>
              {hasAnsweredAny && !examMode && (
                <span className="font-semibold text-foreground">{accuracyPct}%</span>
              )}
            </div>
          </div>
        </DrawerHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-4">
          {/* Grille de navigation 6 colonnes */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Questions
            </span>
            <div className="grid grid-cols-6 gap-2">
              {series.questions.map((q, idx) => {
                const a = series.userAnswers?.[q.id];
                const locked = isLockedProgressiveStep(
                  series.questions,
                  idx,
                  series.userAnswers,
                  examMode
                );
                let cls = "border-border bg-background text-foreground";
                if (locked) {
                  cls =
                    "cursor-not-allowed border-dashed border-border bg-secondary/30 text-muted-foreground";
                } else if (a?.validated && !examMode) {
                  cls = a.isCorrect
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-rose-600 bg-rose-600 text-white";
                } else if (getEffectivePickedLetters(a).length > 0) {
                  cls = "border-primary bg-primary/15 font-semibold text-foreground";
                }
                if (idx === safeIdx && !locked) {
                  cls += " ring-2 ring-ring ring-offset-1 ring-offset-card";
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    disabled={locked}
                    aria-label={
                      locked ? `Question ${idx + 1} verrouillée` : `Question ${idx + 1}`
                    }
                    onClick={() => {
                      onJumpToQuestion(idx);
                      onOpenChange(false);
                      if (passationLayout === "list") {
                        window.setTimeout(() => {
                          document
                            .getElementById(`card-${q.id}`)
                            ?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }, 120);
                      } else {
                        scrollAppToTop("smooth");
                      }
                    }}
                    className={cn(
                      "flex h-10 items-center justify-center rounded-xl border font-mono-metric text-xs tabular-nums transition-transform active:scale-95",
                      cls
                    )}
                  >
                    {locked ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Affichage & Mode Examen */}
          <div className="grid grid-cols-2 gap-2 border-t border-border/75 pt-4">
            <button
              type="button"
              onClick={() =>
                closeAnd(() =>
                  onLayoutChange(passationLayout === "focused" ? "list" : "focused")
                )
              }
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-secondary/40 px-3 text-xs font-medium text-foreground active:scale-[0.98]"
            >
              {passationLayout === "focused" ? (
                <>
                  <LayoutList className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Vue liste</span>
                </>
              ) : (
                <>
                  <Square className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Mode 1 par 1</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (examMode && examSecondsLeft !== null && examSecondsLeft > 0) {
                  setConfirmExitExam(true);
                } else {
                  closeAnd(() => onToggleExamMode(!examMode));
                }
              }}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold active:scale-[0.98]",
                examMode
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-secondary/40 text-foreground"
              )}
            >
              <Timer className="h-4 w-4" aria-hidden="true" />
              <span>{examMode ? "Quitter examen" : "Mode examen"}</span>
            </button>
          </div>

          {confirmExitExam && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
              <span className="text-foreground">Arrêter le chrono et afficher les corrections ?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitExam(false);
                  closeAnd(() => onToggleExamMode(false));
                }}
                className="shrink-0 rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
              >
                Confirmer
              </button>
            </div>
          )}

          {/* Prolonger la session */}
          {(canAppendMore || hasNextChapter) && (
            <div className="space-y-2 border-t border-border/75 pt-4">
              <div className="grid grid-cols-2 gap-2">
                {canAppendMore && (
                  <>
                    <button
                      type="button"
                      disabled={dis5 ?? isGenerating}
                      aria-busy={spin5 ?? false}
                      onClick={() => closeAnd(() => onAppendQuestions(5))}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background text-xs font-medium text-foreground disabled:opacity-45"
                    >
                      {spin5 ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-primary" />
                      )}
                      <span>+5 QCM</span>
                    </button>
                    <button
                      type="button"
                      disabled={dis10 ?? isGenerating}
                      aria-busy={spin10 ?? false}
                      onClick={() => closeAnd(() => onAppendQuestions(10))}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background text-xs font-medium text-foreground disabled:opacity-45"
                    >
                      {spin10 ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-primary" />
                      )}
                      <span>+10 QCM</span>
                    </button>
                  </>
                )}
              </div>

              {hasNextChapter && onAdvanceNextChapter && (
                <button
                  type="button"
                  disabled={disNextPart ?? isGenerating}
                  aria-busy={spinNextPart ?? false}
                  onClick={() => closeAnd(onAdvanceNextChapter)}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 text-xs font-semibold text-primary disabled:opacity-45"
                >
                  {spinNextPart ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>{spinNextPart ? "Préparation…" : nextChapterLabel || "Partie suivante"}</span>
                  {!spinNextPart && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              )}
            </div>
          )}

          {/* Actions de session */}
          <div className="flex items-center justify-between gap-2 border-t border-border/75 pt-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => closeAnd(onExportPdf)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground disabled:opacity-45"
              >
                {isExportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  closeAnd(() => {
                    onResetSeries();
                    scrollAppToTop("smooth");
                  })
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Zéro</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => closeAnd(onFinishSeries)}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
            >
              Terminer
            </button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
};
