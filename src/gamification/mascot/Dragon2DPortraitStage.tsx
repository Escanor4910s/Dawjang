// src/gamification/mascot/Dragon2DPortraitStage.tsx
// Scène Mascotte 2D SVG unifiée : encapsule DragonVectorMascot (véritable SVG articulé 60 fps
// sur les 5 stades d'évolution, zéro photo PNG statique balancée) avec suivi du regard au curseur,
// anneau de progression XP géométrique et réaction tactile immédiate.

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  DRAGON_EQUIPMENT_SLOTS,
  getStageManifest,
  type DragonEquipmentSlotId,
} from "@/gamification/mascot/dragonStageManifest";
import {
  getAuraFinishSpec,
  type DragonAuraFinishId,
} from "@/gamification/mascot/dragonCustomizationStore";
import { DragonVectorMascot } from "@/gamification/mascot/DragonVectorMascot";
import type { DragonStageNumber } from "@/gamification/tokens";
import type { DragonMood } from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export type Dragon2DVariant = "sanctuary" | "hero" | "compact";

export interface Dragon2DPortraitStageProps {
  stage: DragonStageNumber;
  ascension?: number;
  mood?: DragonMood;
  isSpeaking?: boolean;
  equippedSlots?: readonly DragonEquipmentSlotId[];
  highlightSlot?: DragonEquipmentSlotId | null;
  auraFinish?: DragonAuraFinishId;
  locked?: boolean;
  /** Progression normalisée [0..1] au sein du stade courant */
  xpProgress?: number;
  lookX?: number;
  lookY?: number;
  interactive?: boolean;
  burstNonce?: number;
  validationNonce?: number;
  variant?: Dragon2DVariant;
  className?: string;
  onTap?: () => void;
}

export const Dragon2DPortraitStage: React.FC<Dragon2DPortraitStageProps> = ({
  stage,
  ascension = 0,
  mood = "idle",
  isSpeaking = false,
  equippedSlots = [],
  highlightSlot = null,
  auraFinish = "emerald",
  locked = false,
  xpProgress,
  lookX = 0,
  lookY = 0,
  interactive = false,
  burstNonce = 0,
  validationNonce = 0,
  variant = "hero",
  className,
  onTap,
}) => {
  const reduced = Boolean(useReducedMotion());
  const manifest = getStageManifest(stage);
  const auraSpec = getAuraFinishSpec(auraFinish);
  const highlightedSpec = highlightSlot
    ? DRAGON_EQUIPMENT_SLOTS.find((s) => s.id === highlightSlot)
    : null;

  const emotionAccentHex =
    mood === "wrongWince" || mood === "skeptical"
      ? "#E06D3B"
      : mood === "celebrate" || mood === "trumpetFanfare" || mood === "levelUp"
      ? "#34D399"
      : mood === "focus" || mood === "forging"
      ? "#38BDF8"
      : null;

  const accentHex =
    highlightedSpec?.accentHex ??
    emotionAccentHex ??
    (auraFinish === "emerald" ? manifest.rimLightHex : auraSpec.rimHex);

  const [pointerLook, setPointerLook] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [localTapNonce, setLocalTapNonce] = useState(0);
  const [tapJoyActive, setTapJoyActive] = useState(false);
  const tapJoyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (tapJoyTimerRef.current) clearTimeout(tapJoyTimerRef.current);
    };
  }, []);

  const handleInteract = () => {
    if (!interactive) return;
    setLocalTapNonce((n) => n + 1);
    if (mood === "idle" || mood === "resting") {
      setTapJoyActive(true);
      if (tapJoyTimerRef.current) clearTimeout(tapJoyTimerRef.current);
      tapJoyTimerRef.current = setTimeout(() => setTapJoyActive(false), 1150);
    }
    onTap?.();
  };

  const effectiveMood: DragonMood =
    tapJoyActive && (mood === "idle" || mood === "resting")
      ? "celebrate"
      : mood;

  const isSanctuary = variant === "sanctuary";
  const isCompact = variant === "compact";
  const showXpArc =
    isSanctuary && typeof xpProgress === "number" && Number.isFinite(xpProgress);
  const clampedXp = showXpArc ? Math.min(1, Math.max(0.03, xpProgress)) : 0;
  const arcCircumference = 2 * Math.PI * 134;

  const effectiveLookX = pointerLook.x !== 0 ? pointerLook.x : lookX;
  const effectiveLookY = pointerLook.y !== 0 ? pointerLook.y : lookY;

  return (
    <div
      data-dragon-viewport="2d"
      data-dragon-stage={stage}
      data-dragon-mood={mood}
      onPointerEnter={() => {
        if (!reduced) setIsHovered(true);
      }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        setPointerLook({
          x: Math.max(-1, Math.min(1, nx)),
          y: Math.max(-1, Math.min(1, ny)),
        });
      }}
      onPointerLeave={() => {
        setIsHovered(false);
        setIsPressed(false);
        setPointerLook({ x: 0, y: 0 });
      }}
      onPointerDown={() => {
        if (interactive && !reduced) setIsPressed(true);
      }}
      onPointerUp={() => {
        if (isPressed) setIsPressed(false);
      }}
      onPointerCancel={() => {
        if (isPressed) setIsPressed(false);
      }}
      onClick={interactive ? handleInteract : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleInteract();
              }
            }
          : undefined
      }
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `Interagir avec ${manifest.name} (Stade ${manifest.romanNumeral})`
          : undefined
      }
      className={cn(
        "relative flex h-full w-full items-center justify-center select-none",
        interactive &&
          "cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80",
        className
      )}
    >
      {/* Anneau d'évolution géométrique discret pour le Sanctuaire */}
      {showXpArc && (
        <svg
          aria-hidden="true"
          viewBox="0 0 300 300"
          className="pointer-events-none absolute h-[288px] w-[288px] sm:h-[326px] sm:w-[326px]"
        >
          <circle
            cx="150"
            cy="150"
            r="134"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1.5"
          />
          <circle
            cx="150"
            cy="150"
            r="134"
            fill="none"
            stroke={accentHex}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeDasharray={arcCircumference}
            strokeDashoffset={arcCircumference * (1 - clampedXp)}
            transform="rotate(-90 150 150)"
            opacity={locked ? 0.3 : 0.85}
            style={{ transition: "stroke-dashoffset 500ms ease, stroke 300ms ease" }}
          />
        </svg>
      )}

      {/* Halo radial subtil (sans flou néon saturé) */}
      {!isCompact && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute rounded-full transition-opacity duration-300",
            isSanctuary
              ? "h-[236px] w-[236px] sm:h-[268px] sm:w-[268px]"
              : "inset-[10%]"
          )}
          style={{
            background: `radial-gradient(circle, ${accentHex}${
              locked ? "16" : isSanctuary ? "22" : "1C"
            } 0%, transparent 70%)`,
          }}
        />
      )}

      {/* Onde fine de validation / tap (double tempo façon Duolingo, zéro flou excessif) */}
      <AnimatePresence>
        {(localTapNonce > 0 || validationNonce > 0) && !reduced && (
          <motion.span
            key={`ripple-${localTapNonce}-${validationNonce}`}
            aria-hidden="true"
            initial={{ opacity: 0.62, scale: 0.7 }}
            animate={{ opacity: 0, scale: 1.24 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            style={{ borderColor: accentHex }}
            className={cn(
              "pointer-events-none absolute rounded-full border-[1.5px]",
              isSanctuary ? "h-56 w-56" : "inset-[6%]"
            )}
          />
        )}
      </AnimatePresence>

      {/* Véritable mascotte SVG 2D articulée (changement de stade fluide) */}
      <div
        className={cn(
          "relative z-10 flex items-center justify-center",
          isSanctuary
            ? "h-[264px] w-[264px] sm:h-[304px] sm:w-[304px]"
            : "h-full w-full"
        )}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`vec-stage-${stage}`}
            initial={reduced ? false : { opacity: 0, scale: 0.93 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="h-full w-full"
          >
            <DragonVectorMascot
              stage={stage}
              ascension={ascension}
              mood={effectiveMood}
              isSpeaking={isSpeaking}
              equippedSlots={equippedSlots}
              highlightSlot={highlightSlot}
              auraFinish={auraFinish}
              lookX={effectiveLookX}
              lookY={effectiveLookY}
              hovered={isHovered}
              pressed={isPressed}
              burstNonce={burstNonce + localTapNonce}
              validationNonce={validationNonce}
              locked={locked}
              detail="full"
              animated={!reduced}
            />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Dragon2DPortraitStage;
