import React, { useMemo } from "react";
import { ArrowRight, CheckCircle2, Layers, RotateCcw, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareVictoryCard } from "@/components/mobile/ShareVictoryCard";
import { cn } from "@/lib/utils";
import type { SmartDeck, SmartSessionLog } from "@/lib/smart-flashcards/types";

interface SmartSummaryViewProps {
  deck: SmartDeck | null;
  logs: SmartSessionLog[];
  stats: {
    totalUnique: number;
    firstTryCorrect: number;
    partial: number;
    weak: number;
    masteryPct: number;
    weakCardIds: string[];
    resolvedInLoopCount: number;
  };
  nextChapterTitle?: string | null;
  isDemo?: boolean;
  onRetryWeakCards: (cardIds: string[]) => void;
  onContinueNext?: () => void;
  onGoToDeck?: () => void;
  onRestartFull?: () => void;
  onGoToLibrary: () => void;
}

export const SmartSummaryView: React.FC<SmartSummaryViewProps> = ({
  deck,
  logs,
  stats,
  nextChapterTitle,
  isDemo = false,
  onRetryWeakCards,
  onContinueNext,
  onGoToDeck,
  onRestartFull,
  onGoToLibrary,
}) => {
  const { solidLogs, fragileLogs } = useMemo(() => {
    const firstByCard = new Map<string, SmartSessionLog>();
    for (const log of logs) {
      if (!firstByCard.has(log.cardId)) firstByCard.set(log.cardId, log);
    }
    const solid: SmartSessionLog[] = [];
    const fragile: SmartSessionLog[] = [];
    for (const entry of firstByCard.values()) {
      if (entry.status === "correct") solid.push(entry);
      else fragile.push(entry);
    }
    return { solidLogs: solid, fragileLogs: fragile };
  }, [logs]);

  const hasWeakCards = stats.weakCardIds.length > 0;

  return (
    <section className="mx-auto max-w-2xl overflow-x-hidden space-y-5 pb-16">
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 text-center space-y-5">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Session terminée
          </h2>
          {deck && <p className="text-xs text-muted-foreground">{deck.title}</p>}
        </div>

        <dl className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-xl border border-border bg-background p-3">
            <dt className="text-[11px] text-muted-foreground">Maîtrise</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-foreground tabular-nums">
              {stats.masteryPct}%
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <dt className="text-[11px] text-muted-foreground">Solide</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {stats.firstTryCorrect}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <dt className="text-[11px] text-muted-foreground">Fragile</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
              {stats.weak + stats.partial}
            </dd>
          </div>
        </dl>

        {/* Un seul CTA principal (D1) + liens secondaires discrets */}
        <div className="flex flex-col items-center gap-2 pt-1">
          {hasWeakCards ? (
            <Button
              type="button"
              onClick={() => onRetryWeakCards(stats.weakCardIds)}
              className="min-h-[44px] w-full sm:w-auto rounded-xl px-5 text-xs font-semibold gap-1.5"
            >
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Retravailler mes {stats.weakCardIds.length} lacune
                {stats.weakCardIds.length > 1 ? "s" : ""}
              </span>
            </Button>
          ) : nextChapterTitle && onContinueNext && !isDemo ? (
            <Button
              type="button"
              onClick={onContinueNext}
              className="min-h-[44px] w-full sm:w-auto rounded-xl px-5 text-xs font-semibold gap-1.5"
            >
              <span>Chapitre suivant</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : onGoToDeck && !isDemo ? (
            <Button
              type="button"
              onClick={onGoToDeck}
              className="min-h-[44px] w-full sm:w-auto rounded-xl px-5 text-xs font-semibold gap-1.5"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retour au paquet</span>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={onGoToLibrary}
              className="min-h-[44px] w-full sm:w-auto rounded-xl px-5 text-xs font-semibold gap-1.5"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isDemo ? "Créer mon premier paquet" : "Retour aux paquets"}</span>
            </Button>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {hasWeakCards && onGoToDeck && !isDemo && (
              <button
                type="button"
                onClick={onGoToDeck}
                className="min-h-[36px] px-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                Retour au paquet
              </button>
            )}
            {onRestartFull && (
              <button
                type="button"
                onClick={onRestartFull}
                className="inline-flex min-h-[36px] items-center gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Rejouer</span>
              </button>
            )}
            {!isDemo && (
              <button
                type="button"
                onClick={onGoToLibrary}
                className="min-h-[36px] px-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                Mes paquets
              </button>
            )}
          </div>
        </div>
      </div>

      {!isDemo && (
        <ShareVictoryCard
          title={deck?.title || "Session Smart Flashcards"}
          accuracyPct={stats.masteryPct}
          subject={deck?.subject}
        />
      )}

      {/* Bilan focalisé : Ce qui est solide vs Ce qui reste fragile (D1) */}
      {(solidLogs.length > 0 || fragileLogs.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Ce qui est solide ({solidLogs.length})
            </h3>
            {solidLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucune notion validée du premier coup sur ce cycle.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {solidLogs.slice(0, 5).map((item) => (
                  <li
                    key={item.cardId}
                    className="text-xs text-foreground/85 leading-snug line-clamp-2"
                  >
                    {item.prompt}
                  </li>
                ))}
                {solidLogs.length > 5 && (
                  <li className="text-[11px] font-mono text-muted-foreground tabular-nums">
                    +{solidLogs.length - 5} autre{solidLogs.length - 5 > 1 ? "s" : ""} notion
                    {solidLogs.length - 5 > 1 ? "s" : ""}
                  </li>
                )}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-2.5">
            <h3
              className={cn(
                "text-xs font-semibold",
                fragileLogs.length > 0
                  ? "text-rose-700 dark:text-rose-300"
                  : "text-muted-foreground"
              )}
            >
              Ce qui reste fragile ({fragileLogs.length})
            </h3>
            {fragileLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucune lacune détectée sur cette session.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {fragileLogs.slice(0, 5).map((item) => (
                  <li
                    key={item.cardId}
                    className="text-xs text-foreground/85 leading-snug line-clamp-2"
                  >
                    {item.prompt}
                  </li>
                ))}
                {fragileLogs.length > 5 && (
                  <li className="text-[11px] font-mono text-muted-foreground tabular-nums">
                    +{fragileLogs.length - 5} autre{fragileLogs.length - 5 > 1 ? "s" : ""} notion
                    {fragileLogs.length - 5 > 1 ? "s" : ""}
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
