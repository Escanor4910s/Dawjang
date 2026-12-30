import React, { useCallback, useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { evaluateMcqSelection } from "@/lib/smart-flashcards/matchingAlgorithms";
import type { SmartCard, SmartEvalState } from "@/lib/smart-flashcards/types";

interface MultipleChoiceCardProps {
  card: SmartCard;
  evalState: SmartEvalState;
  isOverlayOpen: boolean;
  onSuccess: (isPartial?: boolean) => void;
  onWrong: (hint: string) => void;
}

export const MultipleChoiceCard: React.FC<MultipleChoiceCardProps> = ({
  card,
  evalState,
  isOverlayOpen,
  onSuccess,
  onWrong,
}) => {
  const [pickedIds, setPickedIds] = useState<Array<"A" | "B" | "C" | "D">>([]);
  const { mcq } = card;
  const isCensure = mcq?.mode === "censure";
  const isLocked = evalState !== "idle";

  const toggleOption = useCallback(
    (id: "A" | "B" | "C" | "D") => {
      if (isLocked) return;
      setPickedIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      );
    },
    [isLocked]
  );

  const handleValidate = useCallback(() => {
    if (!mcq || isLocked || pickedIds.length === 0) return;
    const result = evaluateMcqSelection(pickedIds, mcq);
    if (result.isExact) {
      onSuccess(false);
    } else {
      onWrong(
        `${result.correctPickedCount}/${result.expectedCount} proposition(s) attendue(s) identifiée(s)`
      );
    }
  }, [isLocked, pickedIds, mcq, onSuccess, onWrong]);

  useEffect(() => {
    if (!mcq || isOverlayOpen || isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;

      if (["1", "2", "3", "4"].includes(e.key)) {
        const opt = mcq.options[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          toggleOption(opt.id);
        }
      } else if (e.key === "Enter" && pickedIds.length > 0) {
        e.preventDefault();
        handleValidate();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mcq, isOverlayOpen, isLocked, pickedIds.length, toggleOption, handleValidate]);

  if (!mcq) return null;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p
          className={`text-xs font-medium ${
            isCensure ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
          }`}
        >
          {isCensure
            ? "Mode censure — Cochez la ou les proposition(s) fausse(s)"
            : "Choix multiple — Cochez la ou les proposition(s) exacte(s)"}
        </p>
        <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground leading-snug">
          {mcq.question}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {mcq.options.map((opt, idx) => {
          const isChecked = pickedIds.includes(opt.id);
          const isTarget = mcq.targetIds.includes(opt.id);
          const showCorrect = isLocked && isTarget;
          const showWrong = isLocked && isChecked && !isTarget;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={isLocked}
              onClick={() => toggleOption(opt.id)}
              className={`min-h-[48px] w-full text-left px-4 py-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                showCorrect
                  ? "bg-emerald-500/10 border-emerald-500/45 text-foreground"
                  : showWrong
                  ? "bg-rose-500/10 border-rose-500/45 text-foreground"
                  : isChecked
                  ? "bg-primary/10 border-primary text-foreground"
                  : "bg-card border-border hover:border-foreground/30 text-foreground"
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center text-xs font-mono font-semibold shrink-0 transition-colors ${
                    showCorrect
                      ? "bg-emerald-600 border-emerald-600 text-white"
                      : showWrong
                      ? "bg-rose-600 border-rose-600 text-white"
                      : isChecked
                      ? "bg-primary border-primary text-primary-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {opt.id}
                </span>
                <span className="text-sm leading-relaxed">{opt.text}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0 mt-0.5">
                {showCorrect && (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                )}
                {showWrong && (
                  <X className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                )}
                {!isLocked && (
                  <span className="hidden sm:inline text-[11px] font-mono text-muted-foreground/60">
                    {idx + 1}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {!isLocked && (
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-muted-foreground tabular-nums">
            {pickedIds.length > 0
              ? `${pickedIds.length} sélectionnée(s)`
              : "Sélectionnez 1 à 3 propositions"}
          </span>
          <button
            type="button"
            disabled={pickedIds.length === 0}
            onClick={handleValidate}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground disabled:opacity-40 text-xs font-semibold transition-colors"
          >
            Valider
          </button>
        </div>
      )}
    </div>
  );
};
