// src/components/mascot/DawJangDragonRive.tsx
// Façade fine rétrocompatible déléguant directement à DragonDotLottie (100 % gratuit, MIT, zéro Rive/GSAP).

import React from "react";
import { DragonDotLottie } from "@/gamification/mascot/DragonDotLottie";
import {
  DRAGON_DOTLOTTIE_SRC,
  MOOD_TO_SM_INDEX,
  getStagePosterSrc,
  normalizeMoodToDotLottie,
} from "@/gamification/mascot/dotLottieManifest";
import type {
  DragonMood,
  DragonProp,
  DragonStageNumber,
} from "@/lib/dragonEventBus";

/** Conservé pour rétrocompatibilité stricte des appels existants. */
export const DEFAULT_DRAGON_RIV_SRC = DRAGON_DOTLOTTIE_SRC;
export const DRAGON_STATIC_HERO_SRC = getStagePosterSrc(1);

export function resetRiveBinaryCache(): void {
  // No-op : le runtime dotLottie gère nativement le cache de dawjang-dragon.lottie.
}

/** Correspondance numérique couvrant les 11 stances + 3 alias rétrocompatibles (14 clés) */
export const DRAGON_MOOD_INDEX: Record<DragonMood, number> = {
  idle: MOOD_TO_SM_INDEX.idle,
  greeting: MOOD_TO_SM_INDEX.greeting,
  focus: MOOD_TO_SM_INDEX.focus,
  forging: MOOD_TO_SM_INDEX.forging,
  celebrate: MOOD_TO_SM_INDEX.celebrate,
  proudCoach: MOOD_TO_SM_INDEX.proud,
  encourage: MOOD_TO_SM_INDEX.wrong,
  wrongWince: MOOD_TO_SM_INDEX.wrong,
  skeptical: MOOD_TO_SM_INDEX.skeptical,
  streak: MOOD_TO_SM_INDEX.streak,
  streakFire: MOOD_TO_SM_INDEX.streak,
  resting: MOOD_TO_SM_INDEX.resting,
  levelUp: MOOD_TO_SM_INDEX.levelUp,
  trumpetFanfare: MOOD_TO_SM_INDEX.celebrate,
};

export interface DawJangDragonRiveProps {
  stage: DragonStageNumber;
  /** Rangs d'Ascension au-delà du stade 5 (évolution infinie) */
  ascension?: number;
  mood: DragonMood;
  prop?: DragonProp;
  isSpeaking?: boolean;
  triggerType?: "react" | "fanfare" | "wrong";
  burstNonce?: number;
  lookX?: number;
  lookY?: number;
  accentHex?: string;
  src?: string;
  renderMode?: "full" | "micro";
  interactive?: boolean;
  locked?: boolean;
  compact?: boolean;
  className?: string;
  onTap?: () => void;
  onRuntimeChange?: (mode: "rive" | "vector") => void;
}

export const DawJangDragonRive: React.FC<DawJangDragonRiveProps> = ({
  stage,
  ascension = 0,
  mood,
  isSpeaking = false,
  burstNonce = 0,
  src,
  renderMode,
  interactive = false,
  locked = false,
  compact = false,
  className,
  onTap,
}) => {
  const effectiveSrc =
    src && src.endsWith(".lottie") ? src : DRAGON_DOTLOTTIE_SRC;
  const effectiveRenderMode = renderMode ?? (compact ? "micro" : "full");

  return (
    <DragonDotLottie
      stage={stage}
      ascension={ascension}
      mood={normalizeMoodToDotLottie(mood)}
      isSpeaking={isSpeaking}
      burstNonce={burstNonce}
      src={effectiveSrc}
      renderMode={effectiveRenderMode}
      interactive={interactive}
      locked={locked}
      fallbackPosterSrc={getStagePosterSrc(stage)}
      className={className}
      onTap={onTap}
    />
  );
};

export default DawJangDragonRive;
