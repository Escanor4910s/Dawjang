// src/gamification/ui/pantheon/XpBaremeTab.tsx
// Onglet Barème XP & quotas méritocratiques (plafond 850 XP/j, jauge GPU scaleX).

import React from "react";
import { Scale } from "lucide-react";
import {
  DAILY_ACTION_QUOTAS,
  type DailyBudgetState,
  type StudyActionType,
} from "@/hooks/useGamification";
import { cn } from "@/lib/utils";

export interface XpBaremeTabProps {
  dailyBudget: DailyBudgetState;
  dailyCap: number;
}

export const XpBaremeTab: React.FC<XpBaremeTabProps> = ({
  dailyBudget,
  dailyCap,
}) => {
  const ratio = Math.max(
    0.02,
    Math.min(1, dailyBudget.xpEarnedToday / Math.max(1, dailyCap))
  );

  return (
    <div className="mx-auto max-w-[740px] space-y-4">
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-foreground">
            <Scale className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="text-[13.5px] font-semibold">
              Budget XP journalier méritocratique
            </span>
          </div>
          <span className="font-mono text-[12px] font-semibold text-foreground tabular-nums">
            {dailyBudget.xpEarnedToday} / {dailyCap} XP aujourd'hui
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>

        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Chaque XP provient exclusivement d'un effort réel validé, plafonné à{" "}
          <strong className="font-medium text-foreground">
            {dailyCap} XP par jour
          </strong>{" "}
          pour récompenser la régularité plutôt que le bachotage.
        </p>
      </div>

      <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-card">
        {(Object.keys(DAILY_ACTION_QUOTAS) as StudyActionType[]).map((key) => {
          const cfg = DAILY_ACTION_QUOTAS[key];
          const used = dailyBudget.counts[key] || 0;
          const reached = used >= cfg.maxPerDay;
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-4 px-4 py-3 text-[12.5px]"
            >
              <div className="min-w-0">
                <span className="block truncate font-medium text-foreground">
                  {cfg.label}
                </span>
                <span className="font-mono text-[11px] text-primary">
                  {cfg.rewardSummary}
                </span>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                  reached
                    ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-border bg-secondary/60 text-foreground"
                )}
              >
                {used} / {cfg.maxPerDay}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default XpBaremeTab;
