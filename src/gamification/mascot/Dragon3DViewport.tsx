// src/gamification/mascot/Dragon3DViewport.tsx
// Viewport Sanctuaire 2D Studio unifié : met en valeur les 5 illustrations officielles DawJang
// avec parallaxe douce au curseur, poses animées, anneau XP, reliques et cristaux d'Ascension.

import React, { useEffect, useRef, useState } from "react";
import type { DragonEquipmentSlotId } from "@/gamification/mascot/dragonStageManifest";
import type { Dragon3DAction } from "@/gamification/mascot/dragon3dHelpers";
import { Dragon2DPortraitStage } from "@/gamification/mascot/Dragon2DPortraitStage";
import type { DragonAuraFinishId } from "@/gamification/mascot/dragonCustomizationStore";
import type { DragonMood } from "@/lib/dragonEventBus";
import type { DragonStageNumber } from "@/gamification/tokens";
import { cn } from "@/lib/utils";

export type { Dragon3DAction };

/** Cache module-level conservé pour compatibilité Sanctuaire (rendu 2D natif prioritaire, zéro sonde 404). */
export const glbAvailabilityCache = new Map<string, boolean>();

function mapActionToMood(action: Dragon3DAction): DragonMood {
  switch (action) {
    case "roar":
      return "streakFire";
    case "celebrate":
      return "celebrate";
    case "wrong":
      return "wrongWince";
    case "focus":
      return "focus";
    case "sleep":
      return "resting";
    default:
      return "idle";
  }
}

export interface Dragon3DViewportProps {
  stage: DragonStageNumber;
  ascension?: number;
  action?: Dragon3DAction;
  equippedSlots: readonly DragonEquipmentSlotId[];
  highlightSlot?: DragonEquipmentSlotId | null;
  auraFinish?: DragonAuraFinishId;
  locked?: boolean;
  /** Progression normalisée [0..1] en XP au sein du stade courant */
  xpProgress?: number;
  orbitable?: boolean;
  interactive?: boolean;
  burstNonce?: number;
  validationNonce?: number;
  onTap?: () => void;
  onModeChange?: (mode: "3d" | "2.5d") => void;
  className?: string;
}

export const Dragon3DViewport: React.FC<Dragon3DViewportProps> = ({
  stage,
  ascension = 0,
  action = "idle",
  equippedSlots,
  highlightSlot = null,
  auraFinish = "emerald",
  locked = false,
  xpProgress,
  interactive = true,
  burstNonce = 0,
  validationNonce = 0,
  onTap,
  onModeChange,
  className,
}) => {
  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;
  const [webglContextLost] = useState<boolean>(false);

  useEffect(() => {
    onModeChangeRef.current?.("2.5d");
  }, [webglContextLost]);

  return (
    <div className={cn("relative h-full w-full select-none", className)}>
      <Dragon2DPortraitStage
        stage={stage}
        ascension={ascension}
        mood={mapActionToMood(action)}
        equippedSlots={equippedSlots}
        highlightSlot={highlightSlot}
        auraFinish={auraFinish}
        locked={locked}
        xpProgress={xpProgress}
        interactive={interactive}
        burstNonce={burstNonce}
        validationNonce={validationNonce}
        variant="sanctuary"
        onTap={onTap}
      />
    </div>
  );
};

export default Dragon3DViewport;
