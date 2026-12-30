import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Check, Pause } from "lucide-react";
import type { GenerationJobKind } from "@/contexts/GenerationTrackerContext";
import { ORB_ENGINE_PRESETS } from "@/components/generation/orbPresets";
import { cn } from "@/lib/utils";

export type GaugeVisualState = "running" | "paused" | "completed" | "error";

export interface DomainCircularGaugeProps {
  kind: GenerationJobKind;
  pct: number;
  state: GaugeVisualState;
  size?: "orb" | "compact";
  /** Utilisé par QCM pour signaler visuellement que les premières questions sont jouables */
  hasEarlyReady?: boolean;
  className?: string;
}

const CX = 32;
const CY = 32;

function polar(angleDeg: number, r: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CX + Math.cos(rad) * r, y: CY + Math.sin(rad) * r };
}

function buildArcSegment(startDeg: number, endDeg: number, r: number): string {
  const p1 = polar(startDeg, r);
  const p2 = polar(endDeg, r);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

/** Odomètre mécanique partagé : chaque chiffre glisse verticalement sans saut horizontal */
const RollingPercent: React.FC<{
  value: number;
  compact: boolean;
  reducedMotion: boolean;
}> = ({ value, compact, reducedMotion }) => {
  const digits = String(Math.max(0, Math.min(100, Math.round(value)))).split("");
  return (
    <span
      className={cn(
        "inline-flex items-baseline justify-center font-mono font-semibold tabular-nums tracking-tight text-foreground leading-none",
        compact ? "text-[10.5px]" : "text-[12.5px]"
      )}
    >
      {digits.map((digit, index) => (
        <span
          key={`${digits.length}-${index}`}
          className="relative inline-block h-[1.15em] w-[0.64em] overflow-hidden"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={digit}
              initial={reducedMotion ? { opacity: 0 } : { y: "85%", opacity: 0 }}
              animate={reducedMotion ? { opacity: 1 } : { y: "0%", opacity: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { y: "-85%", opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 flex items-center justify-center"
            >
              {digit}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
      <span
        className={cn(
          "ml-[0.5px] font-medium text-muted-foreground",
          compact ? "text-[7.5px]" : "text-[8.5px]"
        )}
      >
        %
      </span>
    </span>
  );
};

interface InnerGaugeProps {
  pct: number;
  accent: string;
  isRunning: boolean;
  isCompleted: boolean;
  reducedMotion: boolean;
  hasEarlyReady?: boolean;
}

/** 1. QCM — Diaphragme de Ciblage (12 segments nets + 4 encoches cardinales) */
const QcmApertureSvg: React.FC<InnerGaugeProps> = ({
  pct,
  accent,
  isRunning,
  hasEarlyReady,
}) => {
  const totalSegments = 12;
  const litSegments = Math.round((pct / 100) * totalSegments);
  const step = 360 / totalSegments;

  return (
    <g>
      {[0, 90, 180, 270].map((deg) => {
        const p1 = polar(deg, 28.6);
        const p2 = polar(deg, 31.0);
        return (
          <line
            key={deg}
            x1={p1.x.toFixed(2)}
            y1={p1.y.toFixed(2)}
            x2={p2.x.toFixed(2)}
            y2={p2.y.toFixed(2)}
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            className="text-muted-foreground/60"
          />
        );
      })}

      {Array.from({ length: totalSegments }, (_, i) => {
        const start = i * step + 4;
        const end = (i + 1) * step - 4;
        const isLit = i < litSegments;
        const isLeading = isRunning && i === Math.min(litSegments, totalSegments - 1);
        return (
          <path
            key={i}
            d={buildArcSegment(start, end, 24.4)}
            fill="none"
            stroke={isLit || isLeading ? accent : "currentColor"}
            strokeWidth="3.1"
            strokeLinecap="butt"
            className={cn(
              "transition-[stroke,opacity] duration-200",
              isLit
                ? "opacity-100"
                : isLeading
                ? "opacity-45"
                : "text-border/75 opacity-70"
            )}
          />
        );
      })}

      {isRunning && hasEarlyReady && (
        <circle cx={CX} cy={3.2} r={2} fill="#10B981" />
      )}
    </g>
  );
};

/** 2. RÉSUMÉ — Compas d'Encre Stratifié (double anneau + 3 jalons éditoriaux) */
const SummaryCompassSvg: React.FC<InnerGaugeProps> = ({
  pct,
  accent,
  isRunning,
  reducedMotion,
}) => {
  const outerR = 26.2;
  const outerC = 2 * Math.PI * outerR;
  const dashOffset = outerC * (1 - pct / 100);
  const milestoneAngles = [0, 120, 240];
  const milestoneThresholds = [15, 52, 86];

  return (
    <g>
      <motion.circle
        cx={CX}
        cy={CY}
        r={21.2}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeDasharray="2.1 3.4"
        className="text-muted-foreground/45"
        style={{ transformOrigin: "32px 32px", transformBox: "view-box" }}
        animate={isRunning && !reducedMotion ? { rotate: 360 } : { rotate: 0 }}
        transition={
          isRunning && !reducedMotion
            ? { duration: 22, ease: "linear", repeat: Infinity }
            : { duration: 0.4 }
        }
      />

      <circle
        cx={CX}
        cy={CY}
        r={outerR}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="text-border/70"
      />

      <motion.circle
        cx={CX}
        cy={CY}
        r={outerR}
        fill="none"
        stroke={accent}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeDasharray={outerC}
        initial={false}
        animate={{ strokeDashoffset: dashOffset }}
        transition={
          reducedMotion
            ? { duration: 0.05 }
            : { type: "spring", stiffness: 110, damping: 24 }
        }
        transform={`rotate(-90 ${CX} ${CY})`}
      />

      {milestoneAngles.map((deg, idx) => {
        const pt = polar(deg, outerR);
        const reached = pct >= milestoneThresholds[idx];
        return (
          <circle
            key={deg}
            cx={pt.x.toFixed(2)}
            cy={pt.y.toFixed(2)}
            r={reached ? 2.1 : 1.5}
            fill={reached ? accent : "hsl(var(--card))"}
            stroke={reached ? accent : "currentColor"}
            strokeWidth="1.1"
            className={cn(
              "transition-[fill,stroke] duration-300",
              !reached && "text-border"
            )}
          />
        );
      })}
    </g>
  );
};

/** 3. EXAMEN BLANC — Chronographe d'Épreuve (lunette 36 index + aiguille radiale) */
const ExamChronoSvg: React.FC<InnerGaugeProps> = ({
  pct,
  accent,
  isCompleted,
  reducedMotion,
}) => {
  const tickCount = 36;
  const litTicks = Math.round((pct / 100) * tickCount);
  const innerR = 22.6;
  const innerC = 2 * Math.PI * innerR;
  const dashOffset = innerC * (1 - pct / 100);
  const needleAngle = (pct / 100) * 360;

  return (
    <g>
      {Array.from({ length: tickCount }, (_, i) => {
        const deg = (i / tickCount) * 360;
        const isMajor = i % 3 === 0;
        const isLit = i < litTicks || isCompleted;
        const p1 = polar(deg, isMajor ? 26.8 : 28.0);
        const p2 = polar(deg, 30.6);
        return (
          <line
            key={i}
            x1={p1.x.toFixed(2)}
            y1={p1.y.toFixed(2)}
            x2={p2.x.toFixed(2)}
            y2={p2.y.toFixed(2)}
            stroke={isLit ? accent : "currentColor"}
            strokeWidth={isMajor ? "1.35" : "0.85"}
            strokeLinecap="round"
            className={cn(
              "transition-[stroke,opacity] duration-200",
              isLit ? "opacity-95" : "text-border opacity-55"
            )}
          />
        );
      })}

      <circle
        cx={CX}
        cy={CY}
        r={innerR}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        className="text-border/55"
      />

      <motion.circle
        cx={CX}
        cy={CY}
        r={innerR}
        fill="none"
        stroke={accent}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeDasharray={innerC}
        initial={false}
        animate={{ strokeDashoffset: dashOffset }}
        transition={
          reducedMotion
            ? { duration: 0.05 }
            : { type: "spring", stiffness: 120, damping: 24 }
        }
        transform={`rotate(-90 ${CX} ${CY})`}
      />

      {!isCompleted && pct > 0 && (
        <motion.g
          style={{ originX: 0.5, originY: 0.5 }}
          initial={false}
          animate={{ rotate: needleAngle }}
          transition={
            reducedMotion
              ? { duration: 0.05 }
              : { type: "spring", stiffness: 120, damping: 22 }
          }
        >
          {/* Cercle fantôme centré garantissant un fill-box centré en (32, 32) */}
          <circle cx={CX} cy={CY} r={26.2} fill="none" stroke="none" />
          <line
            x1={CX}
            y1={CY - 20.2}
            x2={CX}
            y2={CY - 26.2}
            stroke={accent}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </motion.g>
      )}
    </g>
  );
};

/** 4. FLASHCARDS — Couronne de 12 micro-fiches qui s'éclairent en cascade */
const FlashcardFanSvg: React.FC<InnerGaugeProps> = ({
  pct,
  accent,
  isRunning,
  reducedMotion,
}) => {
  const cardCount = 12;
  const litCards = Math.round((pct / 100) * cardCount);
  const guideR = 20.8;
  const guideC = 2 * Math.PI * guideR;
  const dashOffset = guideC * (1 - pct / 100);

  return (
    <g>
      <circle
        cx={CX}
        cy={CY}
        r={guideR}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        className="text-border/60"
      />
      <motion.circle
        cx={CX}
        cy={CY}
        r={guideR}
        fill="none"
        stroke={accent}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray={guideC}
        initial={false}
        animate={{ strokeDashoffset: dashOffset }}
        transition={
          reducedMotion
            ? { duration: 0.05 }
            : { type: "spring", stiffness: 130, damping: 24 }
        }
        transform={`rotate(-90 ${CX} ${CY})`}
      />

      {Array.from({ length: cardCount }, (_, i) => {
        const deg = (i / cardCount) * 360;
        const isLit = i < litCards;
        const isNext = isRunning && i === Math.min(litCards, cardCount - 1);
        return (
          <g key={i} transform={`rotate(${deg} ${CX} ${CY})`}>
            <rect
              x={CX - 2.3}
              y={3.2}
              width={4.6}
              height={5.8}
              rx={1.1}
              fill={isLit ? accent : "hsl(var(--card))"}
              stroke={isLit || isNext ? accent : "currentColor"}
              strokeWidth={isLit ? "0.9" : "1"}
              className={cn(
                "transition-[fill,stroke,opacity] duration-200",
                isLit
                  ? "opacity-95"
                  : isNext
                  ? "opacity-65"
                  : "text-border opacity-75"
              )}
            />
          </g>
        );
      })}
    </g>
  );
};

/** 5. SMART FLASHCARDS — Couronne Harmonique FSRS (20 barres radiales GPU-compositées) */
const SmartSynapseSvg: React.FC<InnerGaugeProps> = ({
  pct,
  accent,
  isRunning,
  isCompleted,
  reducedMotion,
}) => {
  const barCount = 20;
  const litBars = Math.round((pct / 100) * barCount);
  const baseY = CY - 22.8;

  return (
    <g>
      <circle
        cx={CX}
        cy={CY}
        r={21.6}
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        className="text-border/65"
      />

      {Array.from({ length: barCount }, (_, i) => {
        const deg = (i / barCount) * 360;
        const isLit = i < litBars || isCompleted;
        const baseLen = isCompleted ? 6.0 : isLit ? 5.4 : 2.6;

        return (
          <g key={i} transform={`rotate(${deg} ${CX} ${CY})`}>
            <motion.line
              x1={CX}
              y1={baseY}
              x2={CX}
              y2={baseY - baseLen}
              style={{ originX: 0.5, originY: 1 }}
              initial={false}
              animate={
                isLit && isRunning && !reducedMotion
                  ? { scaleY: [1, 1.32, 1] }
                  : { scaleY: 1 }
              }
              transition={
                isLit && isRunning && !reducedMotion
                  ? {
                      duration: 1.35,
                      repeat: Infinity,
                      ease: "easeInOut",
                      delay: (i % 5) * 0.14,
                    }
                  : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              }
              stroke={isLit ? accent : "currentColor"}
              strokeWidth={isLit ? "2.0" : "1.4"}
              strokeLinecap="round"
              className={cn(
                "transition-[stroke,opacity] duration-200",
                isLit ? "opacity-95" : "text-border opacity-60"
              )}
            />
          </g>
        );
      })}
    </g>
  );
};

export const DomainCircularGauge: React.FC<DomainCircularGaugeProps> = ({
  kind,
  pct,
  state,
  size = "orb",
  hasEarlyReady = false,
  className,
}) => {
  const reducedMotion = Boolean(useReducedMotion());
  const preset = ORB_ENGINE_PRESETS[kind];

  const isCompact = size === "compact";
  const isCompleted = state === "completed";
  const isError = state === "error";
  const isPaused = state === "paused";
  const isRunning = state === "running";

  const clampedPct = isCompleted ? 100 : Math.max(0, Math.min(99, Math.round(pct)));

  const resolvedAccent = isError
    ? "hsl(var(--destructive))"
    : isCompleted
    ? preset.completedHex
    : isPaused
    ? "hsl(var(--muted-foreground))"
    : preset.accentHex;

  const innerProps: InnerGaugeProps = {
    pct: clampedPct,
    accent: resolvedAccent,
    isRunning,
    isCompleted,
    reducedMotion,
    hasEarlyReady,
  };

  return (
    <div
      data-gauge-kind={kind}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        isCompact ? "h-10 w-10" : "h-14 w-14",
        className
      )}
    >
      {isCompleted && !reducedMotion && (
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.84, opacity: 0.65 }}
          animate={{ scale: 1.28, opacity: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-0 rounded-full border border-emerald-500/70"
        />
      )}

      <svg
        viewBox="0 0 64 64"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {kind === "qcm" && <QcmApertureSvg {...innerProps} />}
        {kind === "summary" && <SummaryCompassSvg {...innerProps} />}
        {kind === "exam" && <ExamChronoSvg {...innerProps} />}
        {kind === "flashcards" && <FlashcardFanSvg {...innerProps} />}
        {kind === "smart_flashcards" && <SmartSynapseSvg {...innerProps} />}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {isCompleted ? (
          <motion.span
            initial={reducedMotion ? { opacity: 0 } : { scale: 0.55, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
          >
            <Check
              className={cn(
                "text-emerald-600 dark:text-emerald-400 stroke-[2.6]",
                isCompact ? "h-4 w-4" : "h-5 w-5"
              )}
              aria-hidden="true"
            />
          </motion.span>
        ) : isError ? (
          <AlertCircle
            className={cn("text-destructive", isCompact ? "h-4 w-4" : "h-5 w-5")}
            aria-hidden="true"
          />
        ) : isPaused ? (
          <Pause
            className={cn("text-muted-foreground", isCompact ? "h-3.5 w-3.5" : "h-4 w-4")}
            aria-hidden="true"
          />
        ) : (
          <RollingPercent
            value={clampedPct}
            compact={isCompact}
            reducedMotion={reducedMotion}
          />
        )}
      </div>
    </div>
  );
};
