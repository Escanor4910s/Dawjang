// src/components/mascot/DawJangDragonMascot.tsx
// Façade Mascotte Dragon DawJang — 100 % dotLottie gratuit (0 Rive, 0 GSAP, 5 stades + Ascension).

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  DEFAULT_DRAGON_RIV_SRC,
  DawJangDragonRive,
} from "@/components/mascot/DawJangDragonRive";
import {
  DRAGON_STAGE_MANIFEST,
} from "@/gamification/mascot/dragonStageManifest";
import {
  resolveDragonAscension,
  type DragonStageNumber,
} from "@/gamification/tokens";
import type { DragonMood, DragonProp } from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export type MascotMood = DragonMood;

export interface DragonEvolutionStage {
  stage: DragonStageNumber;
  name: string;
  shortName: string;
  minLevel: number;
  nextLevel: number | null;
  tagline: string;
  imageSrc: string;
  ringGradient: string;
  glowColor: string;
  accentHex: string;
}

/**
 * 5 stades visuels dérivés directement de DRAGON_STAGE_MANIFEST (source unique Arbre ↔ Sanctuaire ↔ Avatars).
 */
const STAGE_VISUAL_STYLES: Record<
  DragonStageNumber,
  { ringGradient: string; glowColor: string; accentHex: string }
> = {
  1: {
    ringGradient: "from-[#35C489] via-[#E36B42] to-[#F5BD41]",
    glowColor: "rgba(43, 182, 125, 0.25)",
    accentHex: "#2BB67D",
  },
  2: {
    ringGradient: "from-[#2BB67D] via-[#E36B42] to-[#F5BD41]",
    glowColor: "rgba(227, 107, 66, 0.28)",
    accentHex: "#E36B42",
  },
  3: {
    ringGradient: "from-[#F5BD41] via-[#E36B42] to-[#2BB67D]",
    glowColor: "rgba(245, 189, 65, 0.30)",
    accentHex: "#D99B26",
  },
  4: {
    ringGradient: "from-[#F5BD41] via-[#D96B43] to-[#14533E]",
    glowColor: "rgba(245, 189, 65, 0.34)",
    accentHex: "#D96B43",
  },
  5: {
    ringGradient: "from-[#FFD966] via-[#F5BD41] to-[#2BB67D]",
    glowColor: "rgba(245, 189, 65, 0.42)",
    accentHex: "#E5A93B",
  },
};

export const DRAGON_EVOLUTION_STAGES: DragonEvolutionStage[] =
  DRAGON_STAGE_MANIFEST.map((entry) => ({
    stage: entry.stage,
    name: entry.name,
    shortName: entry.shortName,
    minLevel: entry.minLevel,
    nextLevel: entry.nextLevel,
    tagline: entry.tagline,
    imageSrc: entry.portraitUrl,
    ...STAGE_VISUAL_STYLES[entry.stage],
  }));

export function getDragonStageForLevel(level: number): DragonEvolutionStage {
  const safeLevel = Math.max(1, Number(level) || 1);
  for (let i = DRAGON_EVOLUTION_STAGES.length - 1; i >= 0; i--) {
    if (safeLevel >= DRAGON_EVOLUTION_STAGES[i].minLevel) {
      return DRAGON_EVOLUTION_STAGES[i];
    }
  }
  return DRAGON_EVOLUTION_STAGES[0];
}

const MOOD_QUIPS: Record<MascotMood, string[]> = {
  idle: [
    "Prêt pour une garde de 15 min ?",
    "15 min actives valent 2 h de relecture passive.",
    "Un chapitre à la fois, précision d'abord.",
  ],
  greeting: [
    "Ravi de te revoir ! On attaque la garde ?",
    "Bon retour au Studio — prêt à verrouiller un chapitre ?",
    "Te revoilà ! Ton Dragon est chaud pour cette session.",
  ],
  focus: [
    "Concentration clinique verrouillée.",
    "Lis chaque piège jusqu'au bout.",
  ],
  forging: [
    "Forge docimologique active, garde le cap…",
    "Calibration des items sur ton polycopié…",
  ],
  celebrate: [
    "Propre ! Ton réflexe clinique s'affûte.",
    "Cap franchi sans trembler.",
    "Le Dragon approuve cette maîtrise.",
  ],
  trumpetFanfare: [
    "Fanfare de major ! Cap majeur franchi.",
    "Performance de concours validée.",
  ],
  encourage: [
    "Des révisions FSRS-6 t'attendent — on verrouille ?",
    "Une erreur comprise aujourd'hui = +1 point au concours.",
  ],
  wrongWince: [
    "Piège noté — tu ne tomberas plus dedans.",
    "C'est exactement cet item qui va s'ancrer.",
  ],
  skeptical: [
    "Ta file FSRS s'empile… 10 min suffisent.",
    "Un chapitre attend son tour sur le Radar.",
  ],
  streak: [
    "Flamme de garde vive — cadence d'acier !",
    "Ta régularité fait la différence.",
  ],
  streakFire: [
    "Flamme de garde vive — cadence d'acier !",
    "Ta régularité bat toujours le bachotage.",
  ],
  proudCoach: [
    "Belle discipline de garde, continue sur cette lancée.",
    "Protocole tenu — efficacité chirurgicale.",
  ],
  resting: [
    "Tout est consolidé pour ce soir.",
    "Mode silence clinique actif.",
  ],
  levelUp: [
    "Nouveau grade académique franchi !",
    "Ascension validée — cap sur le prochain stade.",
  ],
};

export interface DawJangDragonMascotProps {
  level?: number;
  stageOverride?: DragonStageNumber;
  mood?: MascotMood;
  prop?: DragonProp;
  isSpeaking?: boolean;
  triggerType?: "react" | "fanfare" | "wrong";
  lookX?: number;
  lookY?: number;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  renderMode?: "full" | "micro";
  className?: string;
  interactive?: boolean;
  showQuipOnTap?: boolean;
  locked?: boolean;
  burstNonce?: number;
  riveSrc?: string;
  onRuntimeChange?: (mode: "rive" | "vector") => void;
  onQuip?: (text: string) => void;
}

const SIZE_CLASSES: Record<NonNullable<DawJangDragonMascotProps["size"]>, string> = {
  xs: "h-9 w-9",
  sm: "h-12 w-12",
  md: "h-16 w-16",
  lg: "h-28 w-28",
  xl: "h-36 w-36",
};

export const DawJangDragonMascot: React.FC<DawJangDragonMascotProps> = ({
  level = 1,
  stageOverride,
  mood = "idle",
  prop = "none",
  isSpeaking = false,
  triggerType,
  lookX = 0,
  lookY = 0,
  size = "md",
  renderMode,
  className,
  interactive = false,
  showQuipOnTap = false,
  locked = false,
  burstNonce = 0,
  riveSrc = DEFAULT_DRAGON_RIV_SRC,
  onRuntimeChange,
  onQuip,
}) => {
  const stageInfo = stageOverride
    ? DRAGON_EVOLUTION_STAGES[stageOverride - 1] || DRAGON_EVOLUTION_STAGES[0]
    : getDragonStageForLevel(level);

  const ascension = stageOverride ? 0 : resolveDragonAscension(level);
  const [tapPulse, setTapPulse] = useState(false);
  const [quipText, setQuipText] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quipIndexRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleTap = () => {
    if (!interactive) return;
    setTapPulse(true);
    if (showQuipOnTap || onQuip) {
      const pool = MOOD_QUIPS[mood] || MOOD_QUIPS.idle;
      const line = pool[quipIndexRef.current % pool.length];
      quipIndexRef.current += 1;
      if (onQuip) {
        onQuip(line);
      } else if (showQuipOnTap) {
        setQuipText(line);
      }
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setTapPulse(false);
      setQuipText(null);
    }, 2400);
  };

  const activeMood: MascotMood =
    tapPulse && mood === "idle" ? "celebrate" : mood;
  const resolvedRenderMode = renderMode ?? (size === "xs" ? "micro" : "full");

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        SIZE_CLASSES[size],
        className
      )}
      role={interactive ? undefined : "img"}
      aria-label={
        interactive
          ? undefined
          : `${stageInfo.name} (Stade ${stageInfo.stage} sur 5)`
      }
    >
      <AnimatePresence>
        {quipText && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.94 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="pointer-events-none absolute -top-11 left-1/2 z-30 w-max max-w-[210px] -translate-x-1/2 rounded-xl border border-border bg-card/95 px-2.5 py-1 text-center text-[11px] font-medium leading-snug text-foreground shadow-lg backdrop-blur-md"
          >
            {quipText}
          </motion.div>
        )}
      </AnimatePresence>

      <DawJangDragonRive
        stage={stageInfo.stage}
        ascension={ascension}
        mood={activeMood}
        prop={prop}
        isSpeaking={isSpeaking || Boolean(quipText)}
        triggerType={triggerType}
        lookX={lookX}
        lookY={lookY}
        accentHex={stageInfo.accentHex}
        burstNonce={burstNonce}
        src={riveSrc}
        renderMode={resolvedRenderMode}
        interactive={interactive}
        locked={locked}
        compact={resolvedRenderMode === "micro"}
        onTap={handleTap}
        onRuntimeChange={onRuntimeChange}
      />
    </div>
  );
};

export default DawJangDragonMascot;
