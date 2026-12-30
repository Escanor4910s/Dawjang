import React, { useMemo, useState } from "react";
import { Check, GripVertical, X } from "lucide-react";
import { seededShuffle } from "@/lib/smart-flashcards/matchingAlgorithms";
import type { SmartCard, SmartEvalState } from "@/lib/smart-flashcards/types";

interface CategorizeCardProps {
  card: SmartCard;
  stepKey: string;
  evalState: SmartEvalState;
  onSuccess: (isPartial?: boolean) => void;
  onWrong: (hint: string) => void;
}

export const CategorizeCard: React.FC<CategorizeCardProps> = ({
  card,
  stepKey,
  evalState,
  onSuccess,
  onWrong,
}) => {
  const cat = card.categorize;
  const isLocked = evalState !== "idle";

  const shuffledItems = useMemo(
    () => (cat ? seededShuffle(cat.items, `cat-${stepKey}`) : []),
    [cat, stepKey]
  );

  const [assignments, setAssignments] = useState<Record<string, "A" | "B">>({});
  const [flaggedWrongIds, setFlaggedWrongIds] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  if (!cat) return null;

  const assignedCount = Object.keys(assignments).length;
  const allAssigned = assignedCount === shuffledItems.length;

  const assignItem = (itemId: string, target: "A" | "B") => {
    if (isLocked) return;
    setAssignments((prev) => ({ ...prev, [itemId]: target }));
    setFlaggedWrongIds((prev) => prev.filter((id) => id !== itemId));
  };

  const handleValidate = () => {
    if (isLocked || !allAssigned) return;
    const wrongIds = shuffledItems
      .filter((item) => assignments[item.id] !== item.target)
      .map((item) => item.id);

    if (wrongIds.length === 0) {
      setFlaggedWrongIds([]);
      onSuccess(false);
    } else {
      setFlaggedWrongIds(wrongIds);
      onWrong(`${wrongIds.length} élément(s) mal classé(s)`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">
          Glissez sur ordinateur ou choisissez directement A / B
        </p>
        <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground leading-snug">
          {cat.instruction}
        </h2>
      </div>

      {/* Zones de dépôt A et B (Desktop DnD + aperçu clair) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {(
          [
            { key: "A" as const, title: cat.categoryA },
            { key: "B" as const, title: cat.categoryB },
          ] as const
        ).map((zone) => {
          const placed = shuffledItems.filter((it) => assignments[it.id] === zone.key);
          return (
            <div
              key={zone.key}
              onDragOver={(e) => {
                if (!isLocked) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (!isLocked && draggingId) {
                  assignItem(draggingId, zone.key);
                  setDraggingId(null);
                }
              }}
              className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-2 min-h-[84px]"
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-primary/15 text-primary font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                  {zone.key}
                </span>
                <span className="text-xs font-semibold text-foreground leading-snug">
                  {zone.title}
                </span>
              </div>
              {placed.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {placed.map((p) => {
                    const isWrongFlag = flaggedWrongIds.includes(p.id);
                    const showOk = isLocked && p.target === zone.key;
                    const showErr = isLocked && p.target !== zone.key;
                    return (
                      <span
                        key={p.id}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                          showOk
                            ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                            : showErr || isWrongFlag
                            ? "bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300"
                            : "bg-card border-border text-foreground"
                        }`}
                      >
                        <span>{p.label}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Liste des 4 items avec boutons segmentés A / B (100 % tactile mobile + draggable desktop) */}
      <div className="space-y-2">
        {shuffledItems.map((item) => {
          const picked = assignments[item.id];
          const isWrongAttempt = flaggedWrongIds.includes(item.id);
          const isCorrectFinal = isLocked && picked === item.target;
          const isWrongFinal = isLocked && picked !== item.target;

          return (
            <div
              key={item.id}
              draggable={!isLocked}
              onDragStart={() => setDraggingId(item.id)}
              onDragEnd={() => setDraggingId(null)}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                isCorrectFinal
                  ? "bg-emerald-500/10 border-emerald-500/40"
                  : isWrongFinal || isWrongAttempt
                  ? "bg-rose-500/10 border-rose-500/40"
                  : "bg-card border-border"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {!isLocked && (
                  <GripVertical
                    className="hidden sm:block h-4 w-4 shrink-0 text-muted-foreground/50 cursor-grab"
                    aria-hidden="true"
                  />
                )}
                <span className="text-sm text-foreground leading-snug">{item.label}</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(["A", "B"] as const).map((choice) => {
                  const selected = picked === choice;
                  const isExpected = isLocked && item.target === choice;
                  return (
                    <button
                      key={choice}
                      type="button"
                      disabled={isLocked}
                      onClick={() => assignItem(item.id, choice)}
                      aria-label={`Classer ${item.label} dans ${choice === "A" ? cat.categoryA : cat.categoryB}`}
                      className={`min-h-[44px] min-w-[44px] rounded-lg border font-mono text-xs font-semibold transition-colors ${
                        isExpected
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : selected && isWrongFinal
                          ? "bg-rose-600 border-rose-600 text-white"
                          : selected
                          ? "bg-primary border-primary text-primary-foreground"
                          : "bg-background border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                      }`}
                    >
                      {choice}
                    </button>
                  );
                })}
                {isCorrectFinal && (
                  <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                )}
                {isWrongFinal && (
                  <X className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!isLocked && (
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-muted-foreground tabular-nums">
            {assignedCount}/{shuffledItems.length} classé(s)
          </span>
          <button
            type="button"
            disabled={!allAssigned}
            onClick={handleValidate}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground disabled:opacity-40 text-xs font-semibold transition-colors"
          >
            Vérifier le classement
          </button>
        </div>
      )}
    </div>
  );
};
