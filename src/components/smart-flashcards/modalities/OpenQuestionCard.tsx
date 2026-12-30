import React, { useState } from "react";
import { Check, Circle } from "lucide-react";
import {
  evaluateOpenAnswer,
  type OpenAnswerEvaluation,
} from "@/lib/smart-flashcards/matchingAlgorithms";
import type { FsrsRating, SmartCard, SmartEvalState } from "@/lib/smart-flashcards/types";

interface OpenQuestionCardProps {
  card: SmartCard;
  effectivePrompt: string;
  evalState: SmartEvalState;
  onConfirmOutcome: (status: "correct" | "partial" | "incorrect", rating?: FsrsRating) => void;
}

export const OpenQuestionCard: React.FC<OpenQuestionCardProps> = ({
  card,
  effectivePrompt,
  evalState,
  onConfirmOutcome,
}) => {
  const [answerText, setAnswerText] = useState("");
  const [evaluation, setEvaluation] = useState<OpenAnswerEvaluation | null>(null);
  const isLocked = evalState !== "idle";

  const handleAnalyze = () => {
    if (!answerText.trim() || evaluation) return;
    const res = evaluateOpenAnswer(answerText, card.openCriteria, card.keywords);
    setEvaluation(res);
  };

  return (
    <div className="space-y-5">
      <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground leading-relaxed">
        {effectivePrompt}
      </h2>

      <textarea
        id={`smart-open-answer-${card.id}`}
        name="openAnswer"
        aria-label="Votre réponse rédigée"
        value={answerText}
        disabled={Boolean(evaluation) || isLocked}
        onChange={(e) => setAnswerText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !evaluation) {
            e.preventDefault();
            handleAnalyze();
          }
        }}
        rows={4}
        placeholder="Rédigez les points essentiels de votre réponse…"
        className="w-full rounded-xl border border-border bg-background p-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-75 resize-none"
      />

      {!evaluation && !isLocked && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            Ctrl + Entrée pour confronter aux critères du cours
          </span>
          <button
            type="button"
            disabled={answerText.trim().length < 3}
            onClick={handleAnalyze}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground disabled:opacity-40 text-xs font-semibold transition-colors"
          >
            Vérifier les critères
          </button>
        </div>
      )}

      {evaluation && (
        <div className="space-y-4 rounded-xl border border-border bg-secondary/30 p-4 animate-in fade-in duration-150">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-foreground">Réponse de référence</p>
            <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
              {card.answer}
            </p>
          </div>

          {evaluation.criteriaResults.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-medium text-muted-foreground tabular-nums">
                Critères détectés ({evaluation.matchedCount}/{evaluation.totalCriteria})
              </p>
              <ul className="space-y-1.5">
                {evaluation.criteriaResults.map((crit) => (
                  <li key={crit.id} className="flex items-start gap-2 text-xs">
                    {crit.matched ? (
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={
                        crit.matched ? "text-foreground font-medium" : "text-muted-foreground"
                      }
                    >
                      {crit.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isLocked && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                Confirmez votre niveau de maîtrise sur cette carte :
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onConfirmOutcome("incorrect", 1)}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl border border-rose-500/35 bg-card hover:bg-rose-500/10 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors"
                >
                  À revoir
                </button>
                <button
                  type="button"
                  onClick={() => onConfirmOutcome("partial", 2)}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl border border-amber-500/35 bg-card hover:bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors"
                >
                  Partiel
                </button>
                <button
                  type="button"
                  onClick={() => onConfirmOutcome("correct", 3)}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl border border-emerald-500/35 bg-card hover:bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-colors"
                >
                  Exact
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
