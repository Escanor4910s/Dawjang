// src/components/mascot/DragonCompanionMedallion.tsx
// Trace Compagnon Persistante : médaillon Dragon entouré d'un anneau circulaire XP en direct + flamme de série.
// Visible sur 100 % des 13 routes (sidebar repliée, en-tête mobile Layout.tsx, et compacts).

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { Flame } from "lucide-react";
import {
  DawJangDragonMascot,
  getDragonStageForLevel,
  type MascotMood,
} from "@/components/mascot/DawJangDragonMascot";
import { XP_ORB_LANDED_EVENT } from "@/components/mascot/XpOrbFlightLayer";
import { cn } from "@/lib/utils";

export interface DragonCompanionMedallionProps {
  level: number;
  levelProgressPercent: number;
  streakDays: number;
  mood?: MascotMood;
  size?: "sm" | "md";
  onClick?: () => void;
  className?: string;
}

export const DragonCompanionMedallion: React.FC<DragonCompanionMedallionProps> = ({
  level,
  levelProgressPercent,
  streakDays,
  mood,
  size = "md",
  onClick,
  className,
}) => {
  const stage = getDragonStageForLevel(level);
  const clampedPct = Math.max(0, Math.min(100, Math.round(levelProgressPercent || 0)));
  const resolvedMood: MascotMood = mood || (streakDays >= 3 ? "streakFire" : "idle");
  const reducedMotion = Boolean(useReducedMotion());
  const [absorbPulse, setAbsorbPulse] = useState(false);
  const shake = useAnimationControls();
  const [gain, setGain] = useState<{ id: number; amount: number } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let gainTimer: ReturnType<typeof setTimeout> | null = null;
    const onOrbLanded = (e: Event) => {
      const detail = (e as CustomEvent<{ amount?: number; last?: boolean }>).detail;
      if (!reducedMotion) {
        void shake.start({
          scale: [1, 1.2, 0.95, 1],
          rotate: [0, -7, 5, 0],
          transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
        });
      }
      setAbsorbPulse(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setAbsorbPulse(false), 220);
      if (detail?.last && detail.amount) {
        setGain({ id: Date.now(), amount: detail.amount });
        if (gainTimer) clearTimeout(gainTimer);
        gainTimer = setTimeout(() => setGain(null), 1300);
      }
    };
    window.addEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
    return () => {
      window.removeEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
      if (timer) clearTimeout(timer);
      if (gainTimer) clearTimeout(gainTimer);
    };
  }, [shake, reducedMotion]);

  const radius = size === "sm" ? 16 : 18;
  const viewBox = size === "sm" ? 36 : 42;
  const center = viewBox / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  return (
    <motion.button
      type="button"
      onClick={onClick}
      animate={shake}
      data-dragon-xp-target="true"
      aria-label={`${stage.name}, stade ${stage.stage} sur 5, niveau ${level} (${clampedPct} % du palier)`}
      title={`${stage.name} · LV.${level} (${clampedPct} %) · ${streakDays} j`}
      className={cn(
        "group relative inline-flex shrink-0 items-center justify-center rounded-full bg-card/90 shadow-sm transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        absorbPulse && "ring-2 ring-emerald-400/70",
        size === "sm" ? "h-9 w-9" : "h-[42px] w-[42px]",
        className
      )}
    >
      {/* Anneau circulaire XP en direct */}
      <svg
        viewBox={`0 0 ${viewBox} ${viewBox}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          className="text-border/80"
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={stage.accentHex}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: "stroke-dashoffset 450ms cubic-bezier(0.22,1,0.36,1)",
            filter:
              absorbPulse || stage.stage >= 4
                ? `drop-shadow(0 0 4px ${stage.accentHex})`
                : undefined,
          }}
        />
      </svg>

      {/* Dragon micro-statique au centre (0 instance WASM dans une pastille 24-28 px) */}
      <DawJangDragonMascot
        level={level}
        mood={resolvedMood}
        listenToLiveEvents
        size="xs"
        renderMode="micro"
        className={size === "sm" ? "h-6 w-6" : "h-7 w-7"}
      />

      {/* Blason discret du stade d'évolution (I..V) */}
      <span
        aria-hidden="true"
        style={{ backgroundColor: stage.accentHex }}
        className="pointer-events-none absolute -left-0.5 -top-0.5 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 font-mono text-[8px] font-extrabold leading-none text-white ring-1 ring-background"
      >
        {stage.romanNumeral}
      </span>

      {/* Flamme de série discrète si active */}
      {streakDays > 0 && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 inline-flex h-4 min-w-[16px] items-center justify-center gap-0.5 rounded-full bg-foreground px-1 font-mono text-[8.5px] font-bold leading-none text-background ring-1 ring-background tabular-nums"
        >
          <Flame className="h-2.5 w-2.5 text-amber-400" />
          {streakDays}
        </span>
      )}
      <AnimatePresence>
        {gain && !reducedMotion && (
          <motion.span
            key={gain.id}
            aria-hidden="true"
            initial={{ opacity: 0, y: 4, scale: 0.8 }}
            animate={{ opacity: 1, y: -26, scale: 1 }}
            exit={{ opacity: 0, y: -40 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-background shadow-md"
          >
            +{gain.amount} XP
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

export default DragonCompanionMedallion;
