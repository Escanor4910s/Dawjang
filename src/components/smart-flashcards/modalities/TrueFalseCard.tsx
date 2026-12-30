import React, { useCallback, useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import type { SmartCard, SmartEvalState } from "@/lib/smart-flashcards/types";

interface TrueFalseCardProps {
  card: SmartCard;
  evalState: SmartEvalState;
  isOverlayOpen: boolean;
  onSuccess: () => void;
  onWrong: (hint: string, immediateFail?: boolean) => void;
}

export const TrueFalseCard: React.FC<TrueFalseCardProps> = ({
  card,
  evalState,
  isOverlayOpen,
  onSuccess,
  onWrong,
}) => {
  const [picked, setPicked] = useState<boolean | null>(null);
  const tf = card.trueFalse;
  const isLocked = evalState !== "idle";

  const choose = useCallback(
    (choice: boolean) => {
      if (!tf || isLocked) return;
      setPicked(choice);
      if (choice === tf.isTrue) {
        onSuccess();
      } else {
        onWrong("Affirmation inexacte", true);
      }
    },
    [tf, isLocked, onSuccess, onWrong]
  );

  useEffect(() => {
    if (!tf || isOverlayOpen || isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;

      if (e.key === "a" || e.key === "A" || e.key === "1") {
        e.preventDefault();
        choose(true);
      } else if (e.key === "b" || e.key === "B" || e.key === "2") {
        e.preventDefault();
        choose(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tf, isOverlayOpen, isLocked, choose]);

  if (!tf) return null;

  const options = [
    { key: "A", label: "Vrai", value: true },
    { key: "B", label: "Faux", value: false },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground leading-relaxed">
        {tf.statement}
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {options.map((opt) => {
          const isSelected = picked === opt.value;
          const isRight = opt.value === tf.isTrue;
          const showCorrect = isLocked && isRight;
          const showWrong = isLocked && isSelected && !isRight;

          return (
            <button
              key={opt.key}
              type="button"
              disabled={isLocked}
              onClick={() => choose(opt.value)}
              className={`min-h-[52px] px-4 py-4 rounded-xl border flex items-center justify-between transition-colors ${
                showCorrect
                  ? "bg-emerald-500/10 border-emerald-500/45 text-foreground"
                  : showWrong
                  ? "bg-rose-500/10 border-rose-500/45 text-foreground"
                  : "bg-card border-border hover:border-primary text-foreground"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-md border border-border flex items-center justify-center text-xs font-mono font-semibold text-muted-foreground">
                  {opt.key}
                </span>
                <span className="text-sm font-semibold">{opt.label}</span>
              </div>
              {showCorrect && (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              )}
              {showWrong && (
                <X className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
