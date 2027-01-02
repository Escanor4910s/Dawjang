import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Award, ChevronRight, Flame } from "lucide-react";
import {
  DawJangDragonMascot,
  getDragonStageForLevel,
  type MascotMood,
} from "@/components/mascot/DawJangDragonMascot";
import { useGenerationTracker } from "@/contexts/GenerationTrackerContext";
import { XP_ORB_LANDED_EVENT } from "@/components/mascot/XpOrbFlightLayer";
import { buildContextualEncouragement } from "@/gamification/mascot/dragonMicroEncouragements";
import { resolveDragonStageEvolutionProgress } from "@/gamification/mascot/dragonStageManifest";
import { isExamSilentRoute, subscribeDragonEvents } from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export interface ActivityCell {
  isoDate: string;
  dayLetter: string;
  shortDate: string;
  actions: number;
  level: 0 | 1 | 2 | 3;
  isToday: boolean;
}

export interface MomentumCompanionCardProps {
  activity28d: ActivityCell[];
  activeDaysCount: number;
  dueReviewCount: number;
  streakDays: number;
  level: number;
  totalXp?: number;
  rankTitle: string;
  xpInCurrentLevel: number;
  xpRequiredForNextLevel: number;
  levelProgressPercent: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  onClickActivityCell: (cell: ActivityCell) => void;
  onOpenBadges: (section?: "dragon" | "distinctions") => void;
}

export const MomentumCompanionCard: React.FC<MomentumCompanionCardProps> = ({
  activity28d,
  activeDaysCount,
  dueReviewCount,
  streakDays,
  level,
  totalXp,
  rankTitle,
  xpInCurrentLevel,
  xpRequiredForNextLevel,
  levelProgressPercent,
  unlockedBadgesCount,
  totalBadgesCount,
  onClickActivityCell,
  onOpenBadges,
}) => {
  const { hasActiveGeneration } = useGenerationTracker();
  const reduced = Boolean(useReducedMotion());

  const [range, setRange] = useState<"7d" | "28d">("7d");
  const [focusedIsoDate, setFocusedIsoDate] = useState<string | null>(null);
  const [absorbPulse, setAbsorbPulse] = useState(false);
  const [liveQuip, setLiveQuip] = useState<string | null>(null);
  const [encouragementCursor, setEncouragementCursor] = useState(0);
  const quipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onOrbLanded = () => {
      setAbsorbPulse(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setAbsorbPulse(false), 420);
    };
    window.addEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
    return () => {
      window.removeEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    return subscribeDragonEvents((evt) => {
      if (!evt.bypassExamSilence && isExamSilentRoute()) return;
      if (!evt.quip) return;
      setLiveQuip(evt.quip);
      if (quipTimerRef.current) clearTimeout(quipTimerRef.current);
      quipTimerRef.current = setTimeout(() => setLiveQuip(null), 3800);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (quipTimerRef.current) clearTimeout(quipTimerRef.current);
    };
  }, []);

  const focusedCell = useMemo(
    () => (focusedIsoDate ? activity28d.find((c) => c.isoDate === focusedIsoDate) ?? null : null),
    [activity28d, focusedIsoDate]
  );

  const last7d = useMemo(() => activity28d.slice(-7), [activity28d]);
  const max7d = useMemo(
    () => Math.max(4, ...last7d.map((c) => c.actions)),
    [last7d]
  );
  const total7d = useMemo(
    () => last7d.reduce((acc, c) => acc + c.actions, 0),
    [last7d]
  );
  const total28d = useMemo(
    () => activity28d.reduce((acc, c) => acc + c.actions, 0),
    [activity28d]
  );

  const dragonStage = getDragonStageForLevel(level);
  const evolution = useMemo(
    () =>
      resolveDragonStageEvolutionProgress(level, totalXp, levelProgressPercent),
    [level, totalXp, levelProgressPercent]
  );
  const hour = new Date().getHours();
  const dragonMood: MascotMood = hasActiveGeneration
    ? "forging"
    : dueReviewCount > 0
    ? "encourage"
    : streakDays >= 3
    ? "streak"
    : hour >= 22 || hour < 5
    ? "resting"
    : "idle";

  const xpRatio = Math.max(0.04, Math.min(1, levelProgressPercent / 100));

  const contextualEncouragement = useMemo(
    () =>
      buildContextualEncouragement(
        {
          level,
          levelProgressPercent,
          streakDays,
          dueReviewCount,
          hasActiveGeneration,
          mood: dragonMood,
          hour,
        },
        encouragementCursor
      ),
    [
      level,
      levelProgressPercent,
      streakDays,
      dueReviewCount,
      hasActiveGeneration,
      dragonMood,
      hour,
      encouragementCursor,
    ]
  );

  const chart7d = (
    <div className="grid h-full w-full grid-cols-7 gap-2 items-end">
      {last7d.map((cell) => {
        const pct =
          cell.actions === 0
            ? 12
            : Math.max(22, Math.round((cell.actions / max7d) * 100));
        const isActive = focusedCell?.isoDate === cell.isoDate;

        return (
          <button
            key={cell.isoDate}
            type="button"
            onClick={() => {
              setFocusedIsoDate(cell.isoDate);
              onClickActivityCell(cell);
            }}
            onMouseEnter={() => setFocusedIsoDate(cell.isoDate)}
            onMouseLeave={() => setFocusedIsoDate(null)}
            aria-label={`${cell.shortDate} : ${cell.actions} actions`}
            className="group flex h-full flex-col items-center justify-end gap-1.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex w-full flex-1 items-end">
              <motion.span
                initial={reduced ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={reduced ? { duration: 0 } : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                style={{ height: `${pct}%` }}
                className={cn(
                  "w-full origin-bottom rounded-lg transition-colors duration-150",
                  cell.actions === 0
                    ? isActive
                      ? "bg-foreground/25"
                      : "bg-secondary group-hover:bg-border"
                    : cell.isToday || isActive
                    ? "bg-primary"
                    : "bg-primary/45 group-hover:bg-primary/80"
                )}
              />
            </div>
            <span
              className={cn(
                "font-mono text-[10px] font-medium leading-none",
                cell.isToday
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground"
              )}
            >
              {cell.dayLetter}
            </span>
          </button>
        );
      })}
    </div>
  );

  const chart28d = (
    <div className="grid w-full grid-cols-7 gap-1.5 self-center">
      {activity28d.map((cell) => {
        const tone = {
          0: "bg-secondary/80 border-border/50",
          1: "bg-primary/25 border-primary/30",
          2: "bg-primary/55 border-primary/60",
          3: "bg-primary border-primary",
        }[cell.level];

        return (
          <button
            key={cell.isoDate}
            type="button"
            onClick={() => {
              setFocusedIsoDate(cell.isoDate);
              onClickActivityCell(cell);
            }}
            onMouseEnter={() => setFocusedIsoDate(cell.isoDate)}
            onMouseLeave={() => setFocusedIsoDate(null)}
            aria-label={`${cell.shortDate} : ${cell.actions} actions`}
            className={cn(
              "h-5 rounded-[5px] border transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              tone,
              cell.isToday && "ring-2 ring-foreground ring-offset-1 ring-offset-card"
            )}
          />
        );
      })}
    </div>
  );

  return (
    <section
      aria-label="Rythme d'étude et progression"
      data-dragon-xp-target="true"
      data-dragon-xp-priority="hero"
      className={cn(
        "flex h-full flex-col justify-between overflow-hidden rounded-[22px] border border-border/80 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-shadow duration-300",
        absorbPulse && "ring-2 ring-primary/50"
      )}
    >
      {/* Partie haute : Rythme 7j / 28j */}
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">
              Rythme d’étude
            </h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground tabular-nums min-h-[18px]">
              {focusedCell
                ? `${focusedCell.shortDate} · ${focusedCell.actions} action${
                    focusedCell.actions > 1 ? "s" : ""
                  }`
                : range === "7d"
                ? `${total7d} action${total7d > 1 ? "s" : ""} cette semaine`
                : `${activeDaysCount}/28 jours actifs · ${total28d} action${
                    total28d > 1 ? "s" : ""
                  }`}
            </p>
          </div>

          {/* Switcher compact 7j / 28j */}
          <div
            role="group"
            aria-label="Période du rythme d'étude"
            className="inline-flex items-center rounded-lg border border-border/80 bg-secondary/50 p-0.5"
          >
            {(["7d", "28d"] as const).map((id) => {
              const active = range === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setRange(id);
                    setFocusedIsoDate(null);
                  }}
                  className={cn(
                    "relative rounded-[6px] px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="momentum-range-pill"
                      transition={
                        reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 32 }
                      }
                      className="absolute inset-0 rounded-[6px] bg-card shadow-2xs ring-1 ring-border/70"
                    />
                  )}
                  <span className="relative z-10">{id === "7d" ? "7 j" : "28 j"}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Visualisation animée 7 jours (barres sculpturales) ou 28 jours (grille compacte) */}
        <div className="h-[108px] flex items-end">
          {reduced ? (
            range === "7d" ? (
              chart7d
            ) : (
              chart28d
            )
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {range === "7d" ? (
                <motion.div
                  key="view-7d"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="h-full w-full"
                >
                  {chart7d}
                </motion.div>
              ) : (
                <motion.div
                  key="view-28d"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="w-full self-center"
                >
                  {chart28d}
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>

        {/* Repères chiffrés discrets */}
        <div className="flex items-center justify-between pt-1 text-[12px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground tabular-nums">
            <Flame className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {streakDays} jour{streakDays > 1 ? "s" : ""} de suite
          </span>

          <button
            type="button"
            onClick={() => onOpenBadges("distinctions")}
            aria-label={`Distinctions : ${unlockedBadgesCount} sur ${totalBadgesCount}`}
            className="inline-flex items-center gap-1 font-mono text-[11.5px] text-muted-foreground transition-colors hover:text-foreground tabular-nums rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Award className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>
              {unlockedBadgesCount}/{totalBadgesCount}
            </span>
          </button>
        </div>
      </div>

      {/* Pied intégré : Compagnon Dragon 2D évolutif + micro-encouragement contextuel */}
      <div className="border-t border-border/80 bg-secondary/30 px-4 py-3.5">
        <div className="flex items-center gap-3.5">
          <div className="relative h-[92px] w-[92px] shrink-0 -my-1.5">
            <DawJangDragonMascot
              level={level}
              totalXp={totalXp}
              xpProgress={evolution.stageProgressRatio}
              mood={dragonMood}
              prop={streakDays >= 5 ? "fireTorch" : "none"}
              isSpeaking={Boolean(liveQuip)}
              size="lg"
              listenToLiveEvents
              className="h-[92px] w-[92px]"
              interactive
              onQuip={(text) => {
                setLiveQuip(text);
                setEncouragementCursor((c) => c + 1);
                if (quipTimerRef.current) clearTimeout(quipTimerRef.current);
                quipTimerRef.current = setTimeout(() => setLiveQuip(null), 3000);
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => onOpenBadges("dragon")}
            className="group min-w-0 flex-1 text-left space-y-1.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[13px] font-semibold text-foreground truncate">
                  {dragonStage.shortName}
                </span>
                <span
                  aria-hidden="true"
                  className="text-[11px] text-muted-foreground/60"
                >
                  ·
                </span>
                <span
                  style={{ color: dragonStage.badgeTextHex }}
                  className="font-mono text-[10.5px] font-semibold tracking-tight shrink-0"
                >
                  Stade {dragonStage.romanNumeral}
                </span>
                <span
                  aria-hidden="true"
                  className="text-[11px] text-muted-foreground/60"
                >
                  ·
                </span>
                <span className="font-mono text-[10.5px] font-medium text-muted-foreground tabular-nums shrink-0">
                  NV.{level}
                </span>
              </div>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-muted-foreground transition-colors group-hover:text-foreground shrink-0">
                <span>Nid</span>
                <ChevronRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>

            <p
              role="status"
              aria-live="polite"
              className={cn(
                "text-[11.5px] leading-snug line-clamp-2",
                liveQuip
                  ? "font-medium text-primary"
                  : "text-muted-foreground"
              )}
            >
              {liveQuip || contextualEncouragement}
            </p>

            <div className="space-y-1 pt-0.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/80">
                <motion.div
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{ scaleX: xpRatio }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }
                  }
                  style={{ backgroundColor: dragonStage.accentHex }}
                  className="h-full w-full origin-left rounded-full"
                />
              </div>
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground tabular-nums">
                <span>
                  {xpInCurrentLevel.toLocaleString("fr-FR")}/
                  {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP
                </span>
                <span className="truncate max-w-[132px]">
                  {evolution.nextManifest
                    ? `→ ${evolution.nextManifest.shortName} (${evolution.xpRemainingToNextStage.toLocaleString("fr-FR")} XP)`
                    : rankTitle}
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>
    </section>
  );
};

export default MomentumCompanionCard;
