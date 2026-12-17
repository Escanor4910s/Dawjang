// src/components/mascot/DawJangDragonRive.tsx
// Façade rétrocompatible zéro-WASM déléguant directement à DawJangDragonPuppet
// (moteur marionnette corps entier 100 % open-source : 0 filigrane Rive, 0 chargement .riv).

import React from "react";
import {
  DEFAULT_DRAGON_RIV_SRC,
  resetRiveAssetVerificationCache,
} from "@/contexts/DragonRiveContext";
import {
  DawJangDragonPuppet,
  DRAGON_STATIC_HERO_SRC,
} from "@/components/mascot/DawJangDragonPuppet";
import type {
  DragonMood,
  DragonProp,
  DragonStageNumber,
} from "@/lib/dragonEventBus";

export { DEFAULT_DRAGON_RIV_SRC, DRAGON_STATIC_HERO_SRC };

export function resetRiveBinaryCache(): void {
  resetRiveAssetVerificationCache();
}

/** Correspondance numérique couvrant les 11 stances + 3 alias rétrocompatibles (14 clés) */
export const DRAGON_MOOD_INDEX: Record<DragonMood, number> = {
  idle: 0,
  greeting: 7,
  focus: 1,
  forging: 1,
  celebrate: 2,
  proudCoach: 2,
  encourage: 3,
  wrongWince: 3,
  skeptical: 3,
  streak: 4,
  streakFire: 4,
  resting: 5,
  levelUp: 6,
  trumpetFanfare: 6,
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
  prop = "none",
  isSpeaking = false,
  triggerType,
  burstNonce = 0,
  lookX = 0,
  lookY = 0,
  accentHex,
  interactive = false,
  locked = false,
  compact = false,
  className,
  onTap,
  onRuntimeChange,
}) => {
  return (
    <DawJangDragonPuppet
      stage={stage}
      ascension={ascension}
      mood={mood}
      prop={prop}
      isSpeaking={isSpeaking}
      triggerType={triggerType}
      burstNonce={burstNonce}
      lookX={lookX}
      lookY={lookY}
      accentHex={accentHex}
      interactive={interactive}
      locked={locked}
      compact={compact}
      className={className}
      onTap={onTap}
      onRuntimeChange={onRuntimeChange}
    />
  );
};

export default DawJangDragonRive;
