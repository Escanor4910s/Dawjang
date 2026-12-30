import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { sattoloDerange } from "@/lib/smart-flashcards/matchingAlgorithms";
import type { SmartCard, SmartEvalState } from "@/lib/smart-flashcards/types";

interface MatchingCardProps {
  card: SmartCard;
  stepKey: string;
  evalState: SmartEvalState;
  isOverlayOpen: boolean;
  onSuccess: (isPartial?: boolean) => void;
  onWrong: (hint: string) => void;
}

const RIGHT_LETTERS = ["A", "B", "C", "D"] as const;

export const MatchingCard: React.FC<MatchingCardProps> = ({
  card,
  stepKey,
  evalState,
  isOverlayOpen,
  onSuccess,
  onWrong,
}) => {
  const matching = card.matching;
  const isLocked = evalState !== "idle";

  const leftItems = useMemo(() => matching?.pairs || [], [matching]);
  const rightItems = useMemo(
    () => (matching ? sattoloDerange(matching.pairs, `match-${stepKey}`) : []),
    [matching, stepKey]
  );

  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [hadError, setHadError] = useState(false);

  const handleRightPick = useCallback(
    (rightPairId: string) => {
      if (isLocked || !selectedLeftId || matchedPairIds.includes(rightPairId)) return;

      if (selectedLeftId === rightPairId) {
        const nextMatched = [...matchedPairIds, rightPairId];
        setMatchedPairIds(nextMatched);
        setSelectedLeftId(null);
        if (nextMatched.length === leftItems.length) {
          onSuccess(hadError);
        }
      } else {
        setHadError(true);
        setSelectedLeftId(null);
        onWrong("Cette association ne correspond pas");
      }
    },
    [isLocked, selectedLeftId, matchedPairIds, leftItems.length, hadError, onSuccess, onWrong]
  );

  // Pilotage clavier : 1-4 sélectionne gauche, A-D relie à droite
  useEffect(() => {
    if (isOverlayOpen || isLocked || !matching) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;

      const num = Number(e.key);
      if (Number.isInteger(num) && num >= 1 && num <= leftItems.length) {
        const pair = leftItems[num - 1];
        if (pair && !matchedPairIds.includes(pair.id)) {
          e.preventDefault();
          setSelectedLeftId(pair.id);
        }
        return;
      }

      const letterIdx = RIGHT_LETTERS.indexOf(
        e.key.toUpperCase() as (typeof RIGHT_LETTERS)[number]
      );
      if (letterIdx >= 0 && letterIdx < rightItems.length && selectedLeftId) {
        const rightPair = rightItems[letterIdx];
        if (rightPair && !matchedPairIds.includes(rightPair.id)) {
          e.preventDefault();
          handleRightPick(rightPair.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isOverlayOpen,
    isLocked,
    matching,
    leftItems,
    rightItems,
    matchedPairIds,
    selectedLeftId,
    handleRightPick,
  ]);

  if (!matching) return null;

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">
          Sélectionnez une notion à gauche (1–{leftItems.length}) puis sa correspondance à droite (A–
          {RIGHT_LETTERS[rightItems.length - 1]})
        </p>
        <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground leading-snug">
          {matching.instruction}
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Colonne Gauche */}
        <div className="space-y-2">
          {leftItems.map((pair, idx) => {
            const isMatched = matchedPairIds.includes(pair.id);
            const isSelected = selectedLeftId === pair.id;
            return (
              <button
                key={pair.id}
                type="button"
                disabled={isLocked || isMatched}
                onClick={() => setSelectedLeftId(pair.id)}
                className={`min-h-[44px] w-full text-left px-3.5 py-3 rounded-xl border transition-colors flex items-center justify-between gap-2.5 ${
                  isMatched
                    ? "bg-emerald-500/10 border-emerald-500/40 text-foreground"
                    : isSelected
                    ? "bg-primary/10 border-primary text-foreground"
                    : "bg-card border-border hover:border-foreground/30 text-foreground"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-medium leading-snug">{pair.left}</span>
                </div>
                {isMatched && (
                  <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {/* Colonne Droite (dérangée par Sattolo) */}
        <div className="space-y-2">
          {rightItems.map((pair, idx) => {
            const isMatched = matchedPairIds.includes(pair.id);
            const letter = RIGHT_LETTERS[idx] || String(idx + 1);
            return (
              <button
                key={pair.id}
                type="button"
                disabled={isLocked || isMatched || !selectedLeftId}
                onClick={() => handleRightPick(pair.id)}
                className={`min-h-[44px] w-full text-left px-3.5 py-3 rounded-xl border transition-colors flex items-center justify-between gap-2.5 ${
                  isMatched
                    ? "bg-emerald-500/10 border-emerald-500/40 text-foreground"
                    : selectedLeftId
                    ? "bg-card border-border hover:border-primary text-foreground"
                    : "bg-secondary/30 border-border/70 text-foreground/80"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
                    {letter}
                  </span>
                  <span className="text-sm leading-snug">{pair.right}</span>
                </div>
                {isMatched && (
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Récapitulatif des correspondances si la carte est échouée */}
      {isLocked && evalState === "incorrect" && (
        <div className="rounded-xl border border-border bg-secondary/35 p-3.5 space-y-1.5 text-xs">
          <p className="font-semibold text-foreground">Correspondances exactes :</p>
          {leftItems.map((p) => (
            <div key={p.id} className="flex flex-wrap items-baseline gap-1.5 text-muted-foreground">
              <strong className="text-foreground">{p.left}</strong>
              <span>→</span>
              <span>{p.right}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
