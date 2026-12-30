// src/components/flashcards/SessionSummaryCard.tsx
// Bilan sobre de fin de session avec lancement direct de nouvelles cartes inédites sur le track terminé.

import React from "react";
import { CheckCircle2, Plus, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShareVictoryCard } from "@/components/mobile/ShareVictoryCard";
import type { SessionSummaryResult } from "./StudySessionPlayer";
import type { LastActiveTrackInfo } from "./LessonPackLibrary";
import type { QuickGenerateTargetContext } from "./QuickGenerateVolumeModal";

interface SessionSummaryCardProps {
  summary: SessionSummaryResult;
  track: LastActiveTrackInfo | null;
  existingTrackCount: number;
  onBack: () => void;
  onReplay: () => void;
  onOpenQuickGenerate: (target: QuickGenerateTargetContext) => void;
}

export const SessionSummaryCard: React.FC<SessionSummaryCardProps> = ({
  summary,
  track,
  existingTrackCount,
  onBack,
  onReplay,
  onOpenQuickGenerate,
}) => {
  const totalRated =
    summary.results[1] + summary.results[2] + summary.results[3] + summary.results[4];
  const solid = summary.results[3] + summary.results[4];
  const retentionPct = totalRated > 0 ? Math.round((solid / totalRated) * 100) : 100;
  const durationSec = Math.max(1, Math.round((summary.finishedAt - summary.startedAt) / 1000));
  const durationLabel =
    durationSec < 60
      ? `${durationSec} s`
      : `${Math.floor(durationSec / 60)} min ${durationSec % 60} s`;

  const quickAngle =
    track &&
    (track.angle === "relevance" || track.angle === "objectives" || track.angle === "annales")
      ? track.angle
      : null;

  return (
    <div className="px-4 sm:px-6 py-6">
      <section className="mx-auto max-w-xl rounded-2xl border border-border/80 bg-card p-6 sm:p-8 text-center space-y-6">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-foreground">Session terminée</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {summary.uniqueReviewed} carte{summary.uniqueReviewed > 1 ? "s" : ""} consolidée
            {summary.uniqueReviewed > 1 ? "s" : ""} en {durationLabel}
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl border border-border/70 bg-background p-3">
            <dt className="text-[11px] text-muted-foreground">Rappel solide</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-foreground tabular-nums">
              {retentionPct}%
            </dd>
          </div>
          <div className="rounded-xl border border-border/70 bg-background p-3">
            <dt className="text-[11px] text-muted-foreground">À revoir</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-destructive tabular-nums">
              {summary.results[1]}
            </dd>
          </div>
          <div className="rounded-xl border border-border/70 bg-background p-3">
            <dt className="text-[11px] text-muted-foreground">Facile</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {summary.results[4]}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="rounded-xl text-xs"
          >
            Retour
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {track && quickAngle && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onOpenQuickGenerate({
                    courseId: track.courseId,
                    lessonTitle: track.lessonTitle,
                    subject: track.subject,
                    angle: quickAngle,
                    trackKey: track.trackKey,
                    targetTitle: track.targetTitle,
                    existingTrackCount,
                    failedCardIds: summary.failedCardIds,
                  })
                }
                className="rounded-xl text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Générer de nouvelles cartes inédites</span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={onReplay}
              className="rounded-xl text-xs gap-1.5"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rejouer une session</span>
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-4 max-w-xl">
        <ShareVictoryCard
          title={track?.targetTitle || track?.lessonTitle || "Session Flashcards"}
          accuracyPct={retentionPct}
          subject={track?.subject}
        />
      </div>
    </div>
  );
};
