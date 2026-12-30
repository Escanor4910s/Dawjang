// src/components/flashcards/FlashcardsReviewCockpit.tsx
// Cockpit de lancement FSRS-6 / Pré-Examen (filtres Leçon + Angles pédagogiques) et explorateur paginé.

import React from "react";
import { BookOpen, Flame, Layers, Play, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { StudySessionMode } from "@/lib/flashcards/sessionBuilder";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";
import { KIND_LABELS, RemBreadcrumb } from "./CardRenderers";
import { ANGLE_META, resolveAngleBucket, type AngleBucket } from "./LessonPackLibrary";

const SESSION_SIZES = [10, 20, 30, 50] as const;

interface ScopeStats {
  total: number;
  due: number;
  fresh: number;
  mastered: number;
  estimatedMinutes: number;
}

interface FlashcardsReviewCockpitProps {
  loading: boolean;
  totalCardsCount: number;
  distinctLessons: string[];
  lessonFilter: string;
  onLessonFilterChange: (lesson: string) => void;
  angleFilter: AngleBucket | "ALL";
  onAngleFilterChange: (angle: AngleBucket | "ALL") => void;
  lessonScopedCount: number;
  angleCountsForLesson: Record<AngleBucket, number>;
  studyMode: StudySessionMode;
  onStudyModeChange: (mode: StudySessionMode) => void;
  sessionSize: number;
  onSessionSizeChange: (size: number) => void;
  scopeStats: ScopeStats;
  scopedCardsCount: number;
  filteredBrowserCards: RemFlashcardV3[];
  visibleLimit: number;
  pageSize: number;
  onLoadMore: () => void;
  onStartSession: () => void;
  onGoToCreate: () => void;
  onDeleteCard: (card: RemFlashcardV3) => void;
  onOpenCoursePdf?: (card: RemFlashcardV3) => void;
}

export const FlashcardsReviewCockpit: React.FC<FlashcardsReviewCockpitProps> = ({
  loading,
  totalCardsCount,
  distinctLessons,
  lessonFilter,
  onLessonFilterChange,
  angleFilter,
  onAngleFilterChange,
  lessonScopedCount,
  angleCountsForLesson,
  studyMode,
  onStudyModeChange,
  sessionSize,
  onSessionSizeChange,
  scopeStats,
  scopedCardsCount,
  filteredBrowserCards,
  visibleLimit,
  pageSize,
  onLoadMore,
  onStartSession,
  onGoToCreate,
  onDeleteCard,
  onOpenCoursePdf,
}) => {
  if (loading) {
    return <div className="h-44 rounded-2xl border border-border/60 bg-secondary/40 animate-pulse" />;
  }

  if (totalCardsCount === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-foreground">
          <Layers className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h2 className="font-display text-lg font-semibold text-foreground">
            Votre banque de flashcards est vide
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Compilez instantanément une synthèse existante (0 crédit IA) ou générez par chapitres,
            objectifs et pièges d&apos;examen.
          </p>
        </div>
        <Button
          type="button"
          onClick={onGoToCreate}
          className="h-10 rounded-xl px-5 text-xs font-semibold gap-1.5"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Créer mes premières cartes</span>
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border/80 bg-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="flashcards-cockpit-lesson-filter"
              name="lessonFilter"
              aria-label="Filtrer par leçon"
              value={lessonFilter}
              onChange={(e) => onLessonFilterChange(e.target.value)}
              className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">Toutes les leçons ({totalCardsCount})</option>
              {distinctLessons.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-xl border border-border bg-secondary/60 p-0.5">
              <button
                type="button"
                onClick={() => onStudyModeChange("srs")}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                  studyMode === "srs"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                FSRS-6
              </button>
              <button
                type="button"
                onClick={() => onStudyModeChange("exam_cram")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                  studyMode === "exam_cram"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Flame className="h-3 w-3 text-amber-500" aria-hidden="true" />
                <span>Pré-examen</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {SESSION_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onSessionSizeChange(sz)}
                className={cn(
                  "h-8 min-w-[2.25rem] rounded-lg border font-mono text-xs font-medium tabular-nums transition-colors",
                  sessionSize === sz
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border/70 bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        {/* Pilules d'Angle Pédagogique */}
        <div
          role="group"
          aria-label="Filtrer par angle pédagogique"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
        >
          <button
            type="button"
            aria-pressed={angleFilter === "ALL"}
            onClick={() => onAngleFilterChange("ALL")}
            className={cn(
              "rounded-xl px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              angleFilter === "ALL"
                ? "bg-foreground text-background"
                : "bg-secondary/60 text-muted-foreground hover:text-foreground"
            )}
          >
            Tous ({lessonScopedCount})
          </button>
          {(Object.keys(ANGLE_META) as AngleBucket[]).map((bucket) => {
            const count = angleCountsForLesson[bucket];
            if (count === 0) return null;
            const Icon = ANGLE_META[bucket].icon;
            const active = angleFilter === bucket;
            return (
              <button
                key={bucket}
                type="button"
                aria-pressed={active}
                onClick={() => onAngleFilterChange(bucket)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary/60 text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                <span>{ANGLE_META[bucket].shortLabel}</span>
                <span className="font-mono text-[10.5px] opacity-80 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-border/60 bg-background p-3.5">
            <dt className="text-[11px] font-medium text-muted-foreground">Dues aujourd&apos;hui</dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-primary tabular-nums">
              {scopeStats.due}
            </dd>
          </div>
          <div className="rounded-xl border border-border/60 bg-background p-3.5">
            <dt className="text-[11px] font-medium text-muted-foreground">Nouvelles</dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-foreground tabular-nums">
              {scopeStats.fresh}
            </dd>
          </div>
          <div className="rounded-xl border border-border/60 bg-background p-3.5">
            <dt className="text-[11px] font-medium text-muted-foreground">Maîtrisées</dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {scopeStats.mastered}
            </dd>
          </div>
          <div className="rounded-xl border border-border/60 bg-background p-3.5">
            <dt className="text-[11px] font-medium text-muted-foreground">Durée estimée</dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-foreground tabular-nums">
              {scopeStats.estimatedMinutes > 0 ? `~${scopeStats.estimatedMinutes} min` : "0 min"}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {studyMode === "exam_cram"
              ? "Priorité maximale aux notions critiques, erreurs QCM et cartes fragiles."
              : "Ordonnancement FSRS-6 avec entrelacement automatique des sections."}
          </span>
          <Button
            type="button"
            disabled={scopedCardsCount === 0}
            onClick={onStartSession}
            className="h-10 rounded-xl px-5 text-xs font-semibold gap-2"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lancer la session ({Math.min(sessionSize, scopedCardsCount)} cartes)</span>
          </Button>
        </div>
      </section>

      {/* Explorateur paginé de la banque */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Banque active ({filteredBrowserCards.length})
          </h2>
        </div>

        {filteredBrowserCards.length === 0 ? (
          <div className="rounded-2xl border border-border/80 bg-card p-8 text-center text-xs text-muted-foreground">
            Aucune carte ne correspond à votre recherche.
          </div>
        ) : (
          <div className="divide-y divide-border/60 rounded-2xl border border-border/80 bg-card overflow-hidden">
            {filteredBrowserCards.slice(0, visibleLimit).map((card) => (
              <div
                key={card.id}
                className="flex items-start justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-secondary/30 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium text-foreground/80">
                      {KIND_LABELS[card.kind]}
                    </span>
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10.5px] font-medium text-primary">
                      {ANGLE_META[resolveAngleBucket(card.originMode)].shortLabel}
                    </span>
                    <RemBreadcrumb path={card.anchor.remPath} />
                  </div>
                  <p className="text-sm font-medium text-foreground leading-snug">
                    {card.content.front}
                  </p>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {card.content.backSummary}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline font-mono text-[11px] text-muted-foreground tabular-nums">
                    {card.status === "new"
                      ? "Nouvelle"
                      : card.status === "mastered"
                      ? `Stab. ${Math.round(card.fsrs.stability)}j`
                      : `${card.repetitionCount} rép.`}
                  </span>
                  {onOpenCoursePdf && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onOpenCoursePdf(card)}
                      aria-label={`Voir le cours pour ${card.lessonTitle}`}
                      title="Voir le cours"
                      className="h-8 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden md:inline">Voir le cours</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onDeleteCard(card)}
                    aria-label="Supprimer cette carte"
                    className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {filteredBrowserCards.length > visibleLimit && (
          <div className="flex justify-center pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onLoadMore}
              className="h-9 rounded-xl text-xs"
            >
              Afficher {Math.min(pageSize, filteredBrowserCards.length - visibleLimit)} cartes
              supplémentaires
            </Button>
          </div>
        )}
      </section>
    </div>
  );
};
