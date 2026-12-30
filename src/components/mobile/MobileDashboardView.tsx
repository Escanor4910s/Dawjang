import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  Flame,
  GraduationCap,
  Layers,
  Plus,
  RotateCcw,
  Swords,
} from "lucide-react";
import {
  DawJangDragonMascot,
  getDragonStageForLevel,
} from "@/components/mascot/DawJangDragonMascot";
import { SPRING_SNAPPY, TAP_SCALE, triggerHaptic } from "@/lib/mobileMotion";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";
import type { StoredCourse } from "@/pages/Library";
import type { QuizSeriesSession } from "@/types/quiz";
import { cn } from "@/lib/utils";

interface MobileDailyGoal {
  id: string;
  label: string;
  done: boolean;
  route?: string;
}

export interface MobileDashboardViewProps {
  firstName: string;
  level: number;
  levelProgressPercent: number;
  streakDays: number;
  dueFsrsCount: number;
  qcmSeries: QuizSeriesSession[];
  summaries: EditorSummaryItem[];
  courses: StoredCourse[];
  dailyGoals: MobileDailyGoal[];
  onToggleGoal: (id: string) => void;
  onStartFsrs: () => void;
  onOpenDragon: () => void;
}

const STUDIO_RAIL = [
  { label: "Cours", route: "/library", icon: BookOpen },
  { label: "QCM", route: "/qcm", icon: CheckCircle2 },
  { label: "Résumés", route: "/summaries", icon: FileText },
  { label: "Fiches", route: "/smart-flashcards", icon: Layers },
  { label: "Examens", route: "/examen-blanc", icon: GraduationCap },
];

export const MobileDashboardView: React.FC<MobileDashboardViewProps> = ({
  firstName,
  level,
  levelProgressPercent,
  streakDays,
  dueFsrsCount,
  qcmSeries,
  summaries,
  courses,
  dailyGoals,
  onToggleGoal,
  onStartFsrs,
  onOpenDragon,
}) => {
  const navigate = useNavigate();
  const reducedMotion = Boolean(useReducedMotion());
  const [tab, setTab] = useState<"recent" | "goals" | "promo">("recent");

  const dragonStage = getDragonStageForLevel(level);
  const latestSeries = qcmSeries[0] || null;
  const completedGoals = dailyGoals.filter((g) => g.done).length;

  const heroAction =
    dueFsrsCount > 0
      ? {
          tag: "Priorité FSRS-6",
          title: `${dueFsrsCount} révision${dueFsrsCount > 1 ? "s" : ""} à verrouiller`,
          cta: "Lancer la révision",
          icon: RotateCcw,
          onClick: onStartFsrs,
        }
      : latestSeries
      ? {
          tag: "Reprendre",
          title: latestSeries.displayTitle || latestSeries.courseRootTitle,
          cta: "Continuer le QCM",
          icon: ArrowRight,
          onClick: () => navigate("/qcm", { state: { openSeriesId: latestSeries.id } }),
        }
      : {
          tag: "Démarrer",
          title: "Transforme ton premier cours en QCM",
          cta: "Importer un cours",
          icon: Plus,
          onClick: () => navigate("/library"),
        };

  const HeroIcon = heroAction.icon;

  return (
    <div data-mobile-dashboard-cockpit="true" className="space-y-5 px-4 pt-3.5 pb-6 md:hidden">
      {/* 1. Ligne identité & Compagnon compacte */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate font-display text-[22px] font-semibold tracking-tight text-foreground">
            {firstName}
          </h1>
          <div className="mt-0.5 flex items-center gap-2 text-[12px] text-muted-foreground">
            <span>{dragonStage.shortName}</span>
            <span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground tabular-nums">
              Niv. {level}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-border/80 bg-card pl-1.5 pr-3 py-1">
          <DawJangDragonMascot
            level={level}
            mood={streakDays >= 3 ? "streakFire" : "idle"}
            size="xs"
            renderMode="micro"
            onClick={() => {
              triggerHaptic("light");
              onOpenDragon();
            }}
            className="h-8 w-8"
          />
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenDragon();
            }}
            aria-label="Ouvrir le sanctuaire du Dragon"
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <span className="flex items-center gap-1 font-mono text-[12px] font-bold text-foreground tabular-nums leading-none">
              <Flame className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {streakDays} j
            </span>
            <span className="mt-1 block h-1 w-10 overflow-hidden rounded-full bg-secondary">
              <span
                className="block h-full origin-left rounded-full bg-primary"
                style={{ transform: `scaleX(${Math.max(0.08, levelProgressPercent / 100)})` }}
              />
            </span>
          </button>
        </div>
      </div>

      {/* 2. CARTE FOCALE UNIQUE (1 action dominante, zéro bruit) */}
      <motion.section
        whileTap={reducedMotion ? undefined : { scale: 0.985 }}
        onClick={() => {
          triggerHaptic("medium");
          heroAction.onClick();
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            heroAction.onClick();
          }
        }}
        className="relative overflow-hidden rounded-[22px] bg-foreground p-5 text-background shadow-[0_16px_38px_-16px_rgba(0,0,0,0.45)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="text-[12px] font-medium text-background/70">
          {heroAction.tag}
        </span>
        <h2 className="mt-1 line-clamp-2 font-display text-[20px] font-semibold leading-snug tracking-tight">
          {heroAction.title}
        </h2>
        <div className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-background px-4 text-[13px] font-semibold text-foreground">
          <span>{heroAction.cta}</span>
          <HeroIcon className="h-4 w-4" aria-hidden="true" />
        </div>
      </motion.section>

      {/* 3. RAIL STUDIO HORIZONTAL (accès 1 tap à tout l'atelier) */}
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 scrollbar-none">
        {STUDIO_RAIL.map((item) => {
          const Icon = item.icon;
          return (
            <motion.button
              key={item.route}
              type="button"
              whileTap={reducedMotion ? undefined : TAP_SCALE}
              onClick={() => {
                triggerHaptic("light");
                navigate(item.route);
              }}
              className="flex shrink-0 items-center gap-2 rounded-2xl border border-border/80 bg-card px-3.5 py-2.5 text-[12.5px] font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="h-4 w-4 text-primary" strokeWidth={1.9} aria-hidden="true" />
              <span>{item.label}</span>
            </motion.button>
          );
        })}
      </div>

      {/* 4. CONTENU UNIFIÉ PAR ONGLETS (Récents / Objectifs / Promo) */}
      <section className="space-y-3">
        <div
          role="tablist"
          aria-label="Activité mobile"
          className="grid grid-cols-3 rounded-2xl border border-border/80 bg-secondary/55 p-1"
        >
          {(
            [
              { id: "recent" as const, label: "Récents" },
              { id: "goals" as const, label: `Objectifs ${completedGoals}/${dailyGoals.length}` },
              { id: "promo" as const, label: "Promo" },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic("light");
                  setTab(t.id);
                }}
                className={cn(
                  "relative h-8 rounded-xl text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "text-foreground font-semibold" : "text-muted-foreground"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="dawjangMobileDashTab"
                    transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
                    className="pointer-events-none absolute inset-0 rounded-xl bg-card shadow-sm"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* ONGLET 1 : RÉCENTS */}
        {tab === "recent" && (
          <div className="divide-y divide-border/65 overflow-hidden rounded-2xl border border-border/80 bg-card">
            {qcmSeries.slice(0, 3).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => navigate("/qcm", { state: { openSeriesId: s.id } })}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-foreground">
                    {s.displayTitle || s.courseRootTitle}
                  </p>
                  <p className="text-[11.5px] text-muted-foreground tabular-nums">
                    QCM ({s.questions.length} questions)
                  </p>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            ))}

            {summaries.slice(0, 2).map((sum) => (
              <button
                key={sum.id}
                type="button"
                onClick={() => navigate(`/summary/${sum.id}`)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-foreground">
                    {sum.title}
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    Résumé ({sum.subject || "Cours"})
                  </p>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            ))}

            {qcmSeries.length === 0 && summaries.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                {courses.length > 0
                  ? `${courses.length} cours prêts dans ta bibliothèque.`
                  : "Appuie sur + pour importer ton premier polycopié."}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 2 : OBJECTIFS DU JOUR */}
        {tab === "goals" && (
          <div className="divide-y divide-border/65 overflow-hidden rounded-2xl border border-border/80 bg-card">
            {dailyGoals.map((goal) => (
              <div key={goal.id} className="flex items-center gap-3 px-4 py-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={goal.done}
                  aria-label={goal.label}
                  onClick={() => {
                    triggerHaptic("light");
                    onToggleGoal(goal.id);
                  }}
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    goal.done
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background"
                  )}
                >
                  {goal.done && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  onClick={() => (goal.route ? navigate(goal.route) : onToggleGoal(goal.id))}
                  className={cn(
                    "min-w-0 flex-1 text-left text-[13px] leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    goal.done ? "line-through text-muted-foreground" : "text-foreground font-medium"
                  )}
                >
                  {goal.label}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ONGLET 3 : PROMO & ARÈNE (Communauté visible dès l'Accueil) */}
        {tab === "promo" && (
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/duels")}
              className="flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-left active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <Swords className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-foreground">
                    Défier un camarade
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    Salon en direct, +95 XP
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate("/examen-blanc")}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-4 text-left active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
                  <GraduationCap className="h-4 w-4 text-primary" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-foreground">
                    Examen blanc
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    Épreuve chronométrée et corrigé
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
