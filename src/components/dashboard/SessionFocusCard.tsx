import React from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  GraduationCap,
  Layers,
  Play,
  Plus,
  RotateCcw,
} from "lucide-react";
import type { QuizSeriesSession } from "@/types/quiz";
import { cn } from "@/lib/utils";

export interface SessionFocusCardProps {
  dueReviewCount: number;
  qcmSeriesCount: number;
  averageQcmScore: number | null;
  summariesCount: number;
  coursesCount: number;
  latestSeries?: QuizSeriesSession;
  latestSeriesProgress?: {
    answered: number;
    total: number;
    scorePct: number | null;
    completionPct: number;
  } | null;
  onStartReview: () => void;
}

function getFormattedToday(): string {
  const raw = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export const SessionFocusCard: React.FC<SessionFocusCardProps> = ({
  dueReviewCount,
  qcmSeriesCount,
  averageQcmScore,
  summariesCount,
  coursesCount,
  latestSeries,
  latestSeriesProgress,
  onStartReview,
}) => {
  const navigate = useNavigate();
  const reduced = Boolean(useReducedMotion());

  const quickWorkshops: Array<{
    label: string;
    meta: string;
    route: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number | string }>;
  }> = [
    {
      label: "QCM",
      meta:
        averageQcmScore !== null
          ? `${qcmSeriesCount} · ${averageQcmScore}%`
          : `${qcmSeriesCount} série${qcmSeriesCount > 1 ? "s" : ""}`,
      route: "/qcm",
      icon: CheckCircle2,
    },
    {
      label: "Fiches",
      meta: dueReviewCount > 0 ? `${dueReviewCount} à revoir` : "À jour",
      route: "/smart-flashcards",
      icon: Layers,
    },
    {
      label: "Examens",
      meta: "45 QCM · 60m",
      route: "/examen-blanc",
      icon: GraduationCap,
    },
    {
      label: "Synthèses",
      meta: `${summariesCount} · ${coursesCount} cours`,
      route: "/summaries",
      icon: FileText,
    },
  ];

  const latestTitle =
    latestSeries?.displayTitle || latestSeries?.courseRootTitle || "";

  return (
    <section
      aria-label="Séance du jour et ateliers"
      className="flex h-full flex-col justify-between overflow-hidden rounded-[22px] border border-border/80 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      {/* Zone principale : 1 information claire, 1 action directe */}
      <div className="p-5 sm:p-7 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-medium text-muted-foreground">
            {getFormattedToday()}
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium tabular-nums",
              dueReviewCount > 0
                ? "border-primary/25 bg-primary/10 text-primary"
                : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                dueReviewCount > 0 ? "bg-primary" : "bg-emerald-500"
              )}
            />
            {dueReviewCount > 0
              ? `${dueReviewCount} notion${dueReviewCount > 1 ? "s" : ""} à revoir`
              : "Révisions à jour"}
          </span>
        </div>

        <div className="space-y-2.5">
          <h1 className="font-serif text-[28px] sm:text-[34px] font-normal leading-[1.12] tracking-[-0.024em] text-foreground">
            {dueReviewCount > 0
              ? `${dueReviewCount} notion${dueReviewCount > 1 ? "s" : ""} à consolider aujourd’hui.`
              : latestTitle
              ? "Votre dernière série est prête à reprendre."
              : "Lancez votre prochaine séance d’étude."}
          </h1>

          <p className="max-w-[54ch] text-[13.5px] sm:text-[14px] leading-relaxed text-muted-foreground">
            {dueReviewCount > 0 ? (
              latestTitle && latestSeriesProgress ? (
                <>
                  Séance en cours :{" "}
                  <span className="font-medium text-foreground">{latestTitle}</span>{" "}
                  ({latestSeriesProgress.answered}/{latestSeriesProgress.total} QCM
                  {latestSeriesProgress.scorePct !== null
                    ? ` · ${latestSeriesProgress.scorePct}%`
                    : ""}
                  ).
                </>
              ) : (
                "Commencez par les notions planifiées pour ancrer vos acquis avant d’ouvrir un nouveau chapitre."
              )
            ) : latestTitle && latestSeriesProgress ? (
              <>
                <span className="font-medium text-foreground">{latestTitle}</span> ·{" "}
                {latestSeriesProgress.answered}/{latestSeriesProgress.total} QCM complétés
                {latestSeriesProgress.scorePct !== null
                  ? ` (${latestSeriesProgress.scorePct}% de réussite)`
                  : ""}
                .
              </>
            ) : (
              "Importez un cours pour générer des QCM, des fiches actives ou un examen blanc."
            )}
          </p>
        </div>

        {/* Actions calibrées */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
          {dueReviewCount > 0 ? (
            <motion.button
              whileHover={reduced ? undefined : { y: -1 }}
              whileTap={reduced ? undefined : { scale: 0.985 }}
              transition={{ duration: 0.14 }}
              type="button"
              onClick={onStartReview}
              className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-[18px] text-[13.5px] font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">Réviser maintenant ({dueReviewCount})</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </motion.button>
          ) : latestSeries ? (
            <motion.button
              whileHover={reduced ? undefined : { y: -1 }}
              whileTap={reduced ? undefined : { scale: 0.985 }}
              transition={{ duration: 0.14 }}
              type="button"
              onClick={() =>
                navigate("/qcm", { state: { openSeriesId: latestSeries.id } })
              }
              className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-[18px] text-[13.5px] font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <Play className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
              <span>Reprendre la série</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </motion.button>
          ) : (
            <motion.button
              whileHover={reduced ? undefined : { y: -1 }}
              whileTap={reduced ? undefined : { scale: 0.985 }}
              transition={{ duration: 0.14 }}
              type="button"
              onClick={() => navigate("/qcm")}
              className="group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-[18px] text-[13.5px] font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Nouvelle série QCM</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </motion.button>
          )}

          {dueReviewCount > 0 && latestSeries ? (
            <button
              type="button"
              onClick={() =>
                navigate("/qcm", { state: { openSeriesId: latestSeries.id } })
              }
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background/70 px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Play className="h-3 w-3 fill-current text-muted-foreground" aria-hidden="true" />
              <span>Reprendre le dernier QCM</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/summaries/new")}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background/70 px-4 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FileText className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Nouvelle synthèse</span>
            </button>
          )}
        </div>
      </div>

      {/* Rail intégré des 4 ateliers : zéro texte tronqué, zéro discours marketing */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-border/80 bg-secondary/25 [&>*]:border-border/75 [&>*:nth-child(n+3)]:border-t sm:[&>*:nth-child(n+3)]:border-t-0 [&>*:nth-child(even)]:border-l sm:[&>*:not(:first-child)]:border-l">
        {quickWorkshops.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => navigate(item.route)}
              className="group flex flex-col justify-between gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/80 bg-card text-muted-foreground transition-colors group-hover:border-primary/35 group-hover:text-primary">
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.85} />
                </span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-muted-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </div>

              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-foreground leading-tight">
                  {item.label}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums truncate">
                  {item.meta}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default SessionFocusCard;
