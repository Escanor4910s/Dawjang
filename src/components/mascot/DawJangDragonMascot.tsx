// src/components/mascot/DawJangDragonMascot.tsx
// Façade Mascotte Dragon DawJang : rendu 2D illustré haute netteté pour les 5 stades d'évolution
// (Dashboard, Nid, Célébrations, Duels, Sidebar) avec animations organiques et réactions temps réel.

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  DEFAULT_DRAGON_RIV_SRC,
  DawJangDragonRive,
} from "@/components/mascot/DawJangDragonRive";
import { Dragon2DPortraitStage } from "@/gamification/mascot/Dragon2DPortraitStage";
import { DragonVectorMascot } from "@/gamification/mascot/DragonVectorMascot";
import {
  useDragonCustomization,
  type DragonAuraFinishId,
} from "@/gamification/mascot/dragonCustomizationStore";
import { pickPetQuip } from "@/gamification/mascot/dragonMicroEncouragements";
import {
  DRAGON_STAGE_MANIFEST,
  resolveDragonStageEvolutionProgress,
  type DragonEquipmentSlotId,
  type DragonStageRoman,
} from "@/gamification/mascot/dragonStageManifest";
import {
  resolveDragonAscension,
  type DragonStageNumber,
} from "@/gamification/tokens";
import {
  isExamSilentRoute,
  subscribeDragonEvents,
  type DragonMood,
  type DragonProp,
} from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export type MascotMood = DragonMood;

export interface DragonEvolutionStage {
  stage: DragonStageNumber;
  romanNumeral: DragonStageRoman;
  name: string;
  shortName: string;
  minLevel: number;
  nextLevel: number | null;
  minXp: number;
  nextStageXp: number | null;
  tagline: string;
  imageSrc: string;
  ringGradient: string;
  glowColor: string;
  accentHex: string;
  badgeBgHex: string;
  badgeTextHex: string;
}

/**
 * 5 stades visuels dérivés directement de DRAGON_STAGE_MANIFEST (source unique Arbre ↔ Sanctuaire ↔ Avatars).
 */
const STAGE_VISUAL_STYLES: Record<
  DragonStageNumber,
  { ringGradient: string; glowColor: string; accentHex: string }
> = {
  1: {
    ringGradient: "from-[#34D399] via-[#10B981] to-[#6EE7B7]",
    glowColor: "rgba(16, 185, 129, 0.28)",
    accentHex: "#10B981",
  },
  2: {
    ringGradient: "from-[#E86F43] via-[#C85A32] to-[#F59E0B]",
    glowColor: "rgba(227, 107, 66, 0.32)",
    accentHex: "#E36B42",
  },
  3: {
    ringGradient: "from-[#2DD4BF] via-[#0F766E] to-[#EAB308]",
    glowColor: "rgba(15, 118, 110, 0.34)",
    accentHex: "#0F766E",
  },
  4: {
    ringGradient: "from-[#B91C1C] via-[#E06D3B] to-[#F5BD41]",
    glowColor: "rgba(185, 28, 28, 0.34)",
    accentHex: "#B91C1C",
  },
  5: {
    ringGradient: "from-[#FEF08A] via-[#F5BD41] to-[#D97706]",
    glowColor: "rgba(245, 189, 65, 0.45)",
    accentHex: "#D97706",
  },
};

export const DRAGON_EVOLUTION_STAGES: DragonEvolutionStage[] =
  DRAGON_STAGE_MANIFEST.map((entry) => ({
    stage: entry.stage,
    romanNumeral: entry.romanNumeral,
    name: entry.name,
    shortName: entry.shortName,
    minLevel: entry.minLevel,
    nextLevel: entry.nextLevel,
    minXp: entry.minXp,
    nextStageXp: entry.nextStageXp,
    tagline: entry.tagline,
    imageSrc: entry.portraitUrl,
    badgeBgHex: entry.badgeBgHex,
    badgeTextHex: entry.badgeTextHex,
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
  /** XP cumulée de l'étudiant (alimente l'anneau XP 3D autour du socle) */
  totalXp?: number;
  /** Progression normalisée explicite [0..1] au sein du stade courant */
  xpProgress?: number;
  /** Affiche un micro-blason romain (I..V) sur les médaillons compacts */
  showStageCrest?: boolean;
  stageOverride?: DragonStageNumber;
  mood?: MascotMood;
  prop?: DragonProp;
  isSpeaking?: boolean;
  triggerType?: "react" | "fanfare" | "wrong";
  lookX?: number;
  lookY?: number;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  renderMode?: "full" | "micro";
  /** Active explicitement le rendu 3D Three.js sculpté (activé par défaut pour lg/xl) */
  render3D?: boolean;
  /** Permet de faire pivoter le dragon à 360° par glisser-déposer */
  orbitable?: boolean;
  /** Écoute les événements temps réel QCM/série/level-up pour réagir en direct */
  listenToLiveEvents?: boolean;
  equippedSlotsOverride?: readonly DragonEquipmentSlotId[];
  auraFinishOverride?: DragonAuraFinishId;
  className?: string;
  interactive?: boolean;
  showQuipOnTap?: boolean;
  locked?: boolean;
  burstNonce?: number;
  riveSrc?: string;
  onClick?: () => void;
  onRuntimeChange?: (mode: "rive" | "vector") => void;
  onQuip?: (text: string) => void;
}

const SIZE_CLASSES: Record<
  NonNullable<DawJangDragonMascotProps["size"]>,
  string
> = {
  xs: "h-9 w-9",
  sm: "h-12 w-12",
  md: "h-16 w-16",
  lg: "h-28 w-28",
  xl: "h-36 w-36",
};

export const DawJangDragonMascot: React.FC<DawJangDragonMascotProps> = ({
  level = 1,
  totalXp,
  xpProgress,
  showStageCrest = false,
  stageOverride,
  mood = "idle",
  prop = "none",
  isSpeaking = false,
  triggerType,
  lookX = 0,
  lookY = 0,
  size = "md",
  renderMode,
  render3D,
  orbitable = false,
  listenToLiveEvents = false,
  equippedSlotsOverride,
  auraFinishOverride,
  className,
  interactive = false,
  showQuipOnTap = false,
  locked = false,
  burstNonce = 0,
  riveSrc = DEFAULT_DRAGON_RIV_SRC,
  onClick,
  onRuntimeChange,
  onQuip,
}) => {
  const reduced = Boolean(useReducedMotion());
  const stageInfo = stageOverride
    ? DRAGON_EVOLUTION_STAGES[stageOverride - 1] || DRAGON_EVOLUTION_STAGES[0]
    : getDragonStageForLevel(level);

  const resolvedXpProgress =
    typeof xpProgress === "number"
      ? xpProgress
      : typeof totalXp === "number"
      ? resolveDragonStageEvolutionProgress(level, totalXp).stageProgressRatio
      : undefined;

  const ascension = stageOverride ? 0 : resolveDragonAscension(level);
  const { activeEquippedSlots, customization } = useDragonCustomization(level);
  const effectiveSlots = equippedSlotsOverride ?? activeEquippedSlots;
  const effectiveAura = auraFinishOverride ?? customization.auraFinish;

  const [tapPulse, setTapPulse] = useState(false);
  const [liveEventMood, setLiveEventMood] = useState<MascotMood | null>(null);
  const [liveBurstNonce, setLiveBurstNonce] = useState(0);
  const [liveValidationNonce, setLiveValidationNonce] = useState(0);
  const [quipText, setQuipText] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quipIndexRef = useRef(0);

  // Compatibilité des props héritées (rendu 2D natif actif sur les 5 stades)
  void render3D;
  void orbitable;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (eventTimerRef.current) clearTimeout(eventTimerRef.current);
    };
  }, []);

  // Abonnement temps réel au bus d'événements (QCM, combos, erreurs, level-up)
  useEffect(() => {
    if (!listenToLiveEvents) return;
    return subscribeDragonEvents((evt) => {
      if (!evt.bypassExamSilence && isExamSilentRoute()) return;
      setLiveEventMood(evt.mood);
      const isPositiveValidation =
        evt.mood === "celebrate" ||
        evt.mood === "levelUp" ||
        evt.mood === "streakFire" ||
        evt.mood === "trumpetFanfare";
      if (isPositiveValidation) {
        setLiveValidationNonce((n) => n + 1);
      }
      if (
        isPositiveValidation ||
        evt.mood === "wrongWince" ||
        evt.mood === "skeptical" ||
        evt.mood === "encourage" ||
        evt.mood === "focus"
      ) {
        setLiveBurstNonce((n) => n + 1);
      }
      if (eventTimerRef.current) clearTimeout(eventTimerRef.current);
      eventTimerRef.current = setTimeout(() => {
        setLiveEventMood(null);
      }, 3600);
    });
  }, [listenToLiveEvents]);

  const isClickable = interactive || Boolean(onClick);

  const handleTap = () => {
    if (!isClickable) return;
    onClick?.();
    if (!interactive) return;
    setTapPulse(true);
    setLiveBurstNonce((n) => n + 1);
    if (showQuipOnTap || onQuip) {
      const pool = MOOD_QUIPS[mood] || MOOD_QUIPS.idle;
      const line =
        mood === "idle" && quipIndexRef.current % 2 === 1
          ? pickPetQuip(quipIndexRef.current)
          : pool[quipIndexRef.current % pool.length];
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
    liveEventMood ?? (tapPulse && mood === "idle" ? "celebrate" : mood);
  const resolvedRenderMode = renderMode ?? (size === "xs" ? "micro" : "full");

  const useCustomLottieSrc = riveSrc !== DEFAULT_DRAGON_RIV_SRC;

  // Micro-médaillon 2D haute netteté pour les petits formats (Sidebar, frises, badges)
  const useCrispStageMedallion =
    !useCustomLottieSrc &&
    (resolvedRenderMode === "micro" || size === "xs" || size === "sm");

  // Scène 2D illustrée complète (5 stades officiels) pour md / lg / xl
  const use2DPortraitStage = !useCustomLottieSrc && !useCrispStageMedallion;

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        SIZE_CLASSES[size],
        className
      )}
      role={interactive && !use2DPortraitStage ? undefined : "img"}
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
            className="pointer-events-none absolute -top-11 left-1/2 z-30 w-max max-w-[220px] -translate-x-1/2 rounded-xl border border-border bg-card px-2.5 py-1 text-center text-[11px] font-medium leading-snug text-foreground shadow-lg"
          >
            {quipText}
          </motion.div>
        )}
      </AnimatePresence>

      {use2DPortraitStage ? (
        <Dragon2DPortraitStage
          stage={stageInfo.stage}
          ascension={ascension}
          mood={activeMood}
          isSpeaking={isSpeaking || Boolean(quipText)}
          equippedSlots={effectiveSlots}
          auraFinish={effectiveAura}
          locked={locked}
          xpProgress={resolvedXpProgress}
          lookX={lookX}
          lookY={lookY}
          interactive={isClickable}
          burstNonce={burstNonce + liveBurstNonce}
          validationNonce={liveValidationNonce}
          variant={size === "xl" ? "hero" : "compact"}
          onTap={handleTap}
        />
      ) : useCrispStageMedallion ? (
        isClickable ? (
          <motion.button
            type="button"
            onClick={handleTap}
            whileHover={reduced ? undefined : { scale: 1.07, y: -1 }}
            whileTap={reduced ? undefined : { scale: 0.91, y: 1 }}
            transition={{ type: "spring", stiffness: 520, damping: 24 }}
            aria-label={`Interagir avec ${stageInfo.name}`}
            style={{
              borderColor: locked ? undefined : `${stageInfo.accentHex}70`,
              background: locked ? undefined : stageInfo.badgeBgHex,
            }}
            className="relative flex h-full w-full items-center justify-center rounded-full border p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <AnimatePresence>
              {liveValidationNonce > 0 && !reduced && (
                <motion.span
                  key={`micro-val-${liveValidationNonce}`}
                  aria-hidden="true"
                  initial={{ opacity: 0.85, scale: 0.82 }}
                  animate={{ opacity: 0, scale: 1.5 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400"
                />
              )}
            </AnimatePresence>
            <DragonVectorMascot
              stage={stageInfo.stage}
              mood={activeMood}
              equippedSlots={effectiveSlots}
              auraFinish={effectiveAura}
              locked={locked}
              detail="icon"
              animated={false}
              className="h-full w-full"
            />
            {showStageCrest && (
              <span
                aria-hidden="true"
                style={{ backgroundColor: stageInfo.accentHex }}
                className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 font-mono text-[8px] font-extrabold leading-none text-white ring-1 ring-card"
              >
                {stageInfo.romanNumeral}
              </span>
            )}
          </motion.button>
        ) : (
          <motion.span
            key={reduced ? "micro-static" : `micro-bounce-${liveBurstNonce}`}
            initial={
              reduced || liveBurstNonce === 0
                ? false
                : { scale: 0.88, y: 2 }
            }
            animate={{ scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 460, damping: 18 }}
            style={{
              borderColor: locked ? undefined : `${stageInfo.accentHex}70`,
              background: locked ? undefined : stageInfo.badgeBgHex,
            }}
            className="relative flex h-full w-full items-center justify-center rounded-full border p-0.5"
          >
            <AnimatePresence>
              {liveValidationNonce > 0 && !reduced && (
                <motion.span
                  key={`micro-val-s-${liveValidationNonce}`}
                  aria-hidden="true"
                  initial={{ opacity: 0.85, scale: 0.82 }}
                  animate={{ opacity: 0, scale: 1.5 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400"
                />
              )}
            </AnimatePresence>
            <DragonVectorMascot
              stage={stageInfo.stage}
              mood={activeMood}
              equippedSlots={effectiveSlots}
              auraFinish={effectiveAura}
              locked={locked}
              detail="icon"
              animated={false}
              className="h-full w-full"
            />
            {showStageCrest && (
              <span
                aria-hidden="true"
                style={{ backgroundColor: stageInfo.accentHex }}
                className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 font-mono text-[8px] font-extrabold leading-none text-white ring-1 ring-card"
              >
                {stageInfo.romanNumeral}
              </span>
            )}
          </motion.span>
        )
      ) : (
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
          burstNonce={burstNonce + liveBurstNonce}
          src={riveSrc}
          renderMode={resolvedRenderMode}
          interactive={interactive}
          locked={locked}
          compact={false}
          onTap={handleTap}
          onRuntimeChange={onRuntimeChange}
        />
      )}
    </div>
  );
};

export default DawJangDragonMascot;
