import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  evaluateClozeInput,
  seededShuffle,
} from "@/lib/smart-flashcards/matchingAlgorithms";
import type { SmartCard, SmartEvalState } from "@/lib/smart-flashcards/types";

interface ClozeCardProps {
  card: SmartCard;
  stepKey: string;
  mode: "word_bank" | "fill_blank";
  fuzzyTolerance: boolean;
  evalState: SmartEvalState;
  isOverlayOpen: boolean;
  onSuccess: (isPartial?: boolean) => void;
  onWrong: (hint: string) => void;
}

export const ClozeCard: React.FC<ClozeCardProps> = ({
  card,
  stepKey,
  mode,
  fuzzyTolerance,
  evalState,
  isOverlayOpen,
  onSuccess,
  onWrong,
}) => {
  const { cloze } = card;
  const hasSecond = Boolean(cloze?.secondMissingTerm);
  const isLocked = evalState !== "idle";

  const [pickedFirst, setPickedFirst] = useState<string | null>(null);
  const [pickedSecond, setPickedSecond] = useState<string | null>(null);
  const [wrongWords, setWrongWords] = useState<string[]>([]);

  const [inputFirst, setInputFirst] = useState("");
  const [inputSecond, setInputSecond] = useState("");
  const [fuzzyNote, setFuzzyNote] = useState<string | null>(null);

  const bankChoices = useMemo(() => {
    if (!cloze) return [];
    const pool = [
      cloze.missingTerm,
      ...(cloze.secondMissingTerm ? [cloze.secondMissingTerm] : []),
      ...cloze.distractors,
    ];
    return seededShuffle(Array.from(new Set(pool)), `cloze-${stepKey}`);
  }, [cloze, stepKey]);

  const activeWordChoices = useMemo(
    () =>
      bankChoices.filter(
        (w) => w !== pickedFirst && w !== pickedSecond && !wrongWords.includes(w)
      ),
    [bankChoices, pickedFirst, pickedSecond, wrongWords]
  );

  const handleWordClick = useCallback(
    (word: string) => {
      if (!cloze || isLocked || wrongWords.includes(word)) return;

      if (!pickedFirst) {
        const res = evaluateClozeInput(word, cloze.missingTerm, cloze.acceptedAliases, false);
        if (res.isMatch) {
          setPickedFirst(word);
          if (!hasSecond) {
            onSuccess(wrongWords.length > 0);
          } else {
            setWrongWords([]);
          }
        } else {
          setWrongWords((prev) => [...prev, word]);
          onWrong(`« ${word} » ne convient pas pour le 1er emplacement`);
        }
        return;
      }

      if (hasSecond && !pickedSecond && cloze.secondMissingTerm) {
        const res = evaluateClozeInput(
          word,
          cloze.secondMissingTerm,
          cloze.secondAcceptedAliases,
          false
        );
        if (res.isMatch) {
          setPickedSecond(word);
          onSuccess(wrongWords.length > 0);
        } else {
          setWrongWords((prev) => [...prev, word]);
          onWrong(`« ${word} » ne convient pas pour le 2e emplacement`);
        }
      }
    },
    [isLocked, wrongWords, pickedFirst, pickedSecond, hasSecond, cloze, onSuccess, onWrong]
  );

  const handleVerifyFill = useCallback(() => {
    if (!cloze || isLocked || !inputFirst.trim()) return;
    if (hasSecond && !inputSecond.trim()) return;

    const firstEval = evaluateClozeInput(
      inputFirst,
      cloze.missingTerm,
      cloze.acceptedAliases,
      fuzzyTolerance
    );
    const secondEval =
      hasSecond && cloze.secondMissingTerm
        ? evaluateClozeInput(
            inputSecond,
            cloze.secondMissingTerm,
            cloze.secondAcceptedAliases,
            fuzzyTolerance
          )
        : { isMatch: true, isFuzzyAccepted: false, matchedTarget: "" };

    if (firstEval.isMatch && secondEval.isMatch) {
      if (firstEval.isFuzzyAccepted || secondEval.isFuzzyAccepted) {
        setFuzzyNote("Réponse acceptée avec tolérance orthographique.");
      }
      onSuccess(false);
    } else {
      const hintParts: string[] = [];
      if (!firstEval.isMatch) {
        hintParts.push(`1er terme : « ${cloze.missingTerm.slice(0, 2)}… »`);
      }
      if (hasSecond && !secondEval.isMatch && cloze.secondMissingTerm) {
        hintParts.push(`2e terme : « ${cloze.secondMissingTerm.slice(0, 2)}… »`);
      }
      onWrong(hintParts.join(" — "));
    }
  }, [isLocked, inputFirst, inputSecond, hasSecond, cloze, fuzzyTolerance, onSuccess, onWrong]);

  useEffect(() => {
    if (mode !== "word_bank" || isOverlayOpen || isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;

      const num = Number(e.key);
      if (Number.isInteger(num) && num >= 1 && num <= activeWordChoices.length) {
        e.preventDefault();
        handleWordClick(activeWordChoices[num - 1]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, isOverlayOpen, isLocked, activeWordChoices, handleWordClick]);

  if (!cloze) return null;

  if (mode === "word_bank") {
    return (
      <div className="space-y-6">
        <p className="text-base text-foreground leading-loose">
          {cloze.sentenceBefore}{" "}
          <span
            className={`inline-flex items-center px-3 py-0.5 mx-1 rounded-lg border text-sm font-semibold align-baseline ${
              pickedFirst
                ? "bg-emerald-500/10 border-emerald-500/45 text-emerald-700 dark:text-emerald-300"
                : isLocked
                ? "bg-primary/10 border-primary/40 text-primary"
                : "border-dashed border-primary/70 bg-secondary/40 text-primary"
            }`}
          >
            {pickedFirst || (isLocked ? cloze.missingTerm : hasSecond ? "1" : "•••")}
          </span>{" "}
          {cloze.sentenceMiddle}
          {hasSecond && (
            <>
              {" "}
              <span
                className={`inline-flex items-center px-3 py-0.5 mx-1 rounded-lg border text-sm font-semibold align-baseline ${
                  pickedSecond
                    ? "bg-emerald-500/10 border-emerald-500/45 text-emerald-700 dark:text-emerald-300"
                    : isLocked
                    ? "bg-primary/10 border-primary/40 text-primary"
                    : pickedFirst
                    ? "border-dashed border-primary/70 bg-secondary/40 text-primary"
                    : "border-dashed border-border bg-secondary/30 text-muted-foreground"
                }`}
              >
                {pickedSecond || (isLocked ? cloze.secondMissingTerm : "2")}
              </span>{" "}
              {cloze.sentenceAfter}
            </>
          )}
        </p>

        <div className="flex flex-wrap gap-2 pt-4 border-t border-border">
          {bankChoices.map((word) => {
            const isUsed = word === pickedFirst || word === pickedSecond;
            const isWrong = wrongWords.includes(word);
            const activeIndex = activeWordChoices.indexOf(word);
            const isTarget =
              word === cloze.missingTerm || word === cloze.secondMissingTerm;

            if (isUsed) {
              return (
                <span
                  key={word}
                  className="px-3.5 py-2 rounded-xl border border-dashed border-border text-xs text-transparent select-none"
                >
                  {word}
                </span>
              );
            }

            return (
              <button
                key={word}
                type="button"
                disabled={isLocked || isWrong}
                onClick={() => handleWordClick(word)}
                className={`inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium transition-colors ${
                  isLocked && isTarget
                    ? "bg-emerald-500/10 border-emerald-500/45 text-emerald-700 dark:text-emerald-300"
                    : isWrong
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400 line-through opacity-60"
                    : "bg-card border-border hover:border-primary text-foreground"
                }`}
              >
                {!isLocked && activeIndex >= 0 && (
                  <span className="text-[11px] font-mono text-muted-foreground">
                    {activeIndex + 1}
                  </span>
                )}
                <span>{word}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-base text-foreground leading-loose">
        {cloze.sentenceBefore}{" "}
        <input
          id={`smart-cloze-first-${card.id}`}
          name="clozeFirst"
          aria-label={hasSecond ? "Premier terme à compléter" : "Votre réponse"}
          type="text"
          autoFocus
          disabled={isLocked}
          value={inputFirst}
          onChange={(e) => setInputFirst(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleVerifyFill();
            }
          }}
          placeholder={hasSecond ? "Terme 1…" : "Votre réponse…"}
          className="inline-block min-h-[44px] min-w-[140px] max-w-full sm:max-w-[240px] px-3 py-1.5 mx-1 rounded-lg border border-primary/60 bg-background text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-70"
        />{" "}
        {cloze.sentenceMiddle}
        {hasSecond && (
          <>
            {" "}
            <input
              id={`smart-cloze-second-${card.id}`}
              name="clozeSecond"
              aria-label="Deuxième terme à compléter"
              type="text"
              disabled={isLocked}
              value={inputSecond}
              onChange={(e) => setInputSecond(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleVerifyFill();
                }
              }}
              placeholder="Terme 2…"
              className="inline-block min-h-[44px] min-w-[140px] max-w-full sm:max-w-[240px] px-3 py-1.5 mx-1 rounded-lg border border-primary/60 bg-background text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-70"
            />{" "}
            {cloze.sentenceAfter}
          </>
        )}
      </p>

      {fuzzyNote && (
        <p className="text-xs text-emerald-700 dark:text-emerald-300">{fuzzyNote}</p>
      )}

      {isLocked && evalState === "incorrect" && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Terme(s) attendu(s) :</span>
          <strong className="text-foreground">{cloze.missingTerm}</strong>
          {hasSecond && cloze.secondMissingTerm && (
            <strong className="text-foreground">{cloze.secondMissingTerm}</strong>
          )}
        </div>
      )}

      {!isLocked && (
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-muted-foreground">
            {fuzzyTolerance ? "Tolérance orthographique active" : "Correspondance exacte"}
          </span>
          <button
            type="button"
            disabled={!inputFirst.trim() || (hasSecond && !inputSecond.trim())}
            onClick={handleVerifyFill}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground disabled:opacity-40 text-xs font-semibold transition-colors"
          >
            Vérifier
          </button>
        </div>
      )}
    </div>
  );
};
