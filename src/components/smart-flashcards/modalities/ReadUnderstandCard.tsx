import React, { useEffect, useMemo, useState } from "react";
import {
  createInitialProgress,
  formatNextInterval,
  scheduleFsrs6Review,
} from "@/lib/smart-flashcards/fsrsAdapter";
import type {
  FsrsRating,
  SmartCard,
  SmartCardProgress,
} from "@/lib/smart-flashcards/types";

interface ReadUnderstandCardProps {
  card: SmartCard;
  effectivePrompt: string;
  swapQuestionAnswer: boolean;
  progress?: SmartCardProgress;
  desiredRetention: number;
  isOverlayOpen: boolean;
  onRate: (rating: FsrsRating) => void;
}

export const ReadUnderstandCard: React.FC<ReadUnderstandCardProps> = ({
  card,
  effectivePrompt,
  swapQuestionAnswer,
  progress,
  desiredRetention,
  isOverlayOpen,
  onRate,
}) => {
  const [isRevealed, setIsRevealed] = useState(false);

  const previews = useMemo(() => {
    const now = Date.now();
    const base =
      progress ?? createInitialProgress(card.id, card.deckId || "", card.difficulty, now);
    return ([1, 2, 3, 4] as const).map((rating) => {
      const res = scheduleFsrs6Review(base, rating, desiredRetention, now);
      return formatNextInterval(res.dueAt, now);
    });
  }, [card.id, card.deckId, card.difficulty, progress, desiredRetention]);

  useEffect(() => {
    if (isOverlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.tagName === "BUTTON" ||
          el.tagName === "A" ||
          (el as HTMLElement).isContentEditable)
      ) {
        return;
      }

      if (!isRevealed && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setIsRevealed(true);
        return;
      }
      if (isRevealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        onRate(Number(e.key) as FsrsRating);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isRevealed, isOverlayOpen, onRate]);

  const frontText = swapQuestionAnswer ? card.answer : effectivePrompt;
  const backText = swapQuestionAnswer ? effectivePrompt : card.answer;

  const buttons: Array<{
    rating: FsrsRating;
    keyHint: string;
    label: string;
    interval: string;
    tone: string;
  }> = [
    {
      rating: 1,
      keyHint: "1",
      label: "À revoir",
      interval: previews[0],
      tone: "border-rose-500/30 hover:bg-rose-500/10 text-rose-700 dark:text-rose-300",
    },
    {
      rating: 2,
      keyHint: "2",
      label: "Difficile",
      interval: previews[1],
      tone: "border-amber-500/30 hover:bg-amber-500/10 text-amber-700 dark:text-amber-300",
    },
    {
      rating: 3,
      keyHint: "3",
      label: "Bien",
      interval: previews[2],
      tone: "border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    },
    {
      rating: 4,
      keyHint: "4",
      label: "Facile",
      interval: previews[3],
      tone: "border-primary/35 hover:bg-primary/10 text-primary",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="py-4 sm:py-6 space-y-6">
        <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground leading-relaxed">
          {frontText}
        </h2>

        {!isRevealed ? (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setIsRevealed(true)}
              className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 rounded-xl border border-border bg-secondary/50 hover:bg-secondary text-sm font-medium text-foreground transition-colors"
            >
              <span>Afficher la réponse</span>
              <kbd className="px-1.5 py-0.5 rounded bg-card border border-border text-[10px] font-mono text-muted-foreground">
                Espace
              </kbd>
            </button>
          </div>
        ) : (
          <div className="pt-5 border-t border-border space-y-5 animate-in fade-in duration-150">
            <p className="text-sm sm:text-base text-foreground/90 leading-relaxed whitespace-pre-line">
              {backText}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
              {buttons.map((b) => (
                <button
                  key={b.rating}
                  type="button"
                  onClick={() => onRate(b.rating)}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 py-3 px-2 rounded-xl border bg-card transition-colors active:scale-[0.98] ${b.tone}`}
                >
                  <span className="text-sm font-semibold text-foreground">{b.label}</span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-muted-foreground">
                    <span>{b.interval}</span>
                    <kbd className="rounded bg-secondary px-1 text-[10px]">{b.keyHint}</kbd>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
