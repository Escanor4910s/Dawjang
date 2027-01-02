// src/gamification/ui/pantheon/DragonSanctuaryAtelier.tsx
// Sanctuaire du Dragon : mise en scène muséale épurée (zéro surcharge de pilules, zéro halo néon),
// Arbre d'évolution 5 stades indexé sur le niveau & l'XP, équipements 3D activables en direct
// et viewport 3D WebGL sculpté 360°.

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import {
  Check,
  Crown,
  Flame,
  Gem,
  Infinity as InfinityIcon,
  Lock,
  Scroll,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DRAGON_EQUIPMENT_SLOTS,
  DRAGON_STAGE_MANIFEST,
  computeEvolutionTimelineFill,
  formatCompactXpThreshold,
  getEquippedSlotsForLevel,
  getStageManifest,
  resolveDragonStageEvolutionProgress,
  type DragonEquipmentSlotId,
} from "@/gamification/mascot/dragonStageManifest";
import {
  DRAGON_AURA_FINISHES,
  useDragonCustomization,
} from "@/gamification/mascot/dragonCustomizationStore";
import { pickPetQuip } from "@/gamification/mascot/dragonMicroEncouragements";
import {
  Dragon3DViewport,
  type Dragon3DAction,
} from "@/gamification/mascot/Dragon3DViewport";
import { DragonVectorMascot } from "@/gamification/mascot/DragonVectorMascot";
import {
  ASCENSION_START_LEVEL,
  ASCENSION_STEP_LEVELS,
  MOTION_SPRINGS,
  resolveDragonAscension,
  resolveDragonStage,
  type DragonStageNumber,
} from "@/gamification/tokens";
import {
  DRAGON_SOUND_CHANGED_EVENT,
  isDragonSoundEnabled,
  playDragonSound,
  setDragonSoundEnabled,
} from "@/lib/dragonAudio";
import { cn } from "@/lib/utils";

const SLOT_ICONS: Record<
  DragonEquipmentSlotId,
  React.ComponentType<{ className?: string }>
> = {
  gem: Gem,
  scarf: Scroll,
  crown: Crown,
  halo: Sun,
};

const ACTION_CONTROLS: ReadonlyArray<{ id: Dragon3DAction; label: string }> = [
  { id: "idle", label: "Garde" },
  { id: "focus", label: "Focus" },
  { id: "celebrate", label: "Succès" },
  { id: "wrong", label: "Échec" },
  { id: "roar", label: "Flamme" },
  { id: "sleep", label: "Repos" },
];

export interface DragonSanctuaryAtelierProps {
  level: number;
  rankTitle: string;
  totalXp: number;
  xpInCurrentLevel: number;
  xpRequiredForNextLevel: number;
  levelProgressPercent: number;
  streakDays: number;
  selectedStage?: DragonStageNumber;
  onSelectedStageChange?: (stage: DragonStageNumber) => void;
}

export const DragonSanctuaryAtelier: React.FC<DragonSanctuaryAtelierProps> = ({
  level,
  rankTitle,
  totalXp,
  xpInCurrentLevel,
  xpRequiredForNextLevel,
  levelProgressPercent,
  streakDays,
  selectedStage: controlledStage,
  onSelectedStageChange,
}) => {
  const scopeId = useId();
  const reduced = Boolean(useReducedMotion());
  const currentStage = resolveDragonStage(level);
  const ascension = resolveDragonAscension(level);

  const [internalStage, setInternalStage] =
    useState<DragonStageNumber>(currentStage);
  const selectedStage = controlledStage ?? internalStage;

  const [activeAction, setActiveAction] = useState<Dragon3DAction>("idle");
  const [inspectedSlot, setInspectedSlot] =
    useState<DragonEquipmentSlotId | null>(null);
  const [inspectedAscension, setInspectedAscension] = useState(false);
  const [soundOn, setSoundOn] = useState<boolean>(isDragonSoundEnabled);
  const [equipFlashNonce, setEquipFlashNonce] = useState(0);
  const [poseBurstNonce, setPoseBurstNonce] = useState(0);
  const [validationPulseNonce, setValidationPulseNonce] = useState(0);
  const [petQuip, setPetQuip] = useState<string | null>(null);
  const petCountRef = useRef(0);
  const petTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    customization,
    activeEquippedSlots,
    auraSpec,
    toggleSlot,
    setAuraFinish,
  } = useDragonCustomization(level);

  useEffect(() => {
    const syncSound = () => setSoundOn(isDragonSoundEnabled());
    window.addEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
    return () => {
      window.removeEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
      if (petTimerRef.current) clearTimeout(petTimerRef.current);
    };
  }, []);

  const manifest = getStageManifest(selectedStage);
  const isUnlocked = level >= manifest.minLevel;

  const evolution = useMemo(
    () =>
      resolveDragonStageEvolutionProgress(level, totalXp, levelProgressPercent),
    [level, totalXp, levelProgressPercent]
  );

  const stageAccentHex =
    customization.auraFinish === "emerald"
      ? manifest.rimLightHex
      : auraSpec.rimHex;

  const xpNeededForSelected = Math.max(
    0,
    manifest.minXp - Math.round(totalXp || 0)
  );

  const unlockedSlots = useMemo<DragonEquipmentSlotId[]>(
    () => getEquippedSlotsForLevel(level),
    [level]
  );

  // En aperçu d'un stade futur verrouillé, on montre l'équipement emblématique du stade
  const displayedSlots = isUnlocked
    ? activeEquippedSlots
    : manifest.signatureSlots;

  const displayedXpProgress =
    selectedStage === currentStage
      ? evolution.stageProgressRatio
      : isUnlocked
      ? 1
      : 0;

  // N'illumine le dragon que lorsque la relique inspectée est réellement équipée
  const activeHighlightSlot =
    inspectedSlot && activeEquippedSlots.includes(inspectedSlot)
      ? inspectedSlot
      : null;

  const timelineFillRatio = useMemo(
    () => computeEvolutionTimelineFill(level),
    [level]
  );

  const nextMilestoneLevel =
    getStageManifest(currentStage).nextLevel ??
    ASCENSION_START_LEVEL + ASCENSION_STEP_LEVELS * Math.max(1, ascension);

  const handleSelectStage = (stage: DragonStageNumber) => {
    setInternalStage(stage);
    setInspectedAscension(false);
    onSelectedStageChange?.(stage);
    playDragonSound("click");
  };

  const handleToggleSlot = (
    slotId: DragonEquipmentSlotId,
    unlocked: boolean
  ) => {
    setInspectedAscension(false);
    setInspectedSlot(slotId);
    if (unlocked) {
      toggleSlot(slotId);
      setEquipFlashNonce((n) => n + 1);
      playDragonSound("proud");
    } else {
      playDragonSound("click");
    }
  };

  const handlePetDragon = () => {
    const line = pickPetQuip(petCountRef.current);
    petCountRef.current += 1;
    setPetQuip(line);
    playDragonSound("tap");
    if (petTimerRef.current) clearTimeout(petTimerRef.current);
    petTimerRef.current = setTimeout(() => setPetQuip(null), 2600);
  };

  const loreMessage = petQuip
    ? petQuip
    : inspectedAscension
    ? `Au-delà du niveau ${ASCENSION_START_LEVEL}, ton dragon gagne un rang d'Ascension tous les ${ASCENSION_STEP_LEVELS} niveaux — chaque rang ajoute un cristal en orbite.`
    : inspectedSlot
    ? DRAGON_EQUIPMENT_SLOTS.find((s) => s.id === inspectedSlot)?.lore ?? null
    : null;

  const stageFillRatio =
    selectedStage === currentStage
      ? evolution.stageProgressRatio
      : isUnlocked
      ? 1
      : Math.min(0.99, Math.max(0, totalXp) / Math.max(1, manifest.minXp));

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-white/10 bg-[#0B100E] text-white shadow-[0_24px_64px_-24px_rgba(0,0,0,0.72)]">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.98fr)]">
        {/* ===============================================================
            COLONNE GAUCHE : SCÈNE STUDIO 360° ÉPURÉE (ANCRE FOCALE UNIQUE)
           =============================================================== */}
        <div
          className="relative flex flex-col justify-between border-b border-white/10 p-5 sm:p-7 lg:border-b-0 lg:border-r"
          style={{
            background:
              "radial-gradient(circle at 50% 44%, rgba(28, 46, 38, 0.48) 0%, rgba(11, 16, 14, 0) 68%)",
          }}
        >
          {/* En-tête éditorial sobre (zéro empilement de pilules) */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-white/60 tabular-nums">
                <span className="font-semibold text-amber-300">
                  Niveau {level}
                </span>
                <span aria-hidden="true">·</span>
                <span style={{ color: stageAccentHex }} className="font-semibold">
                  Stade {manifest.romanNumeral} sur 5
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-white/75">{rankTitle}</span>
                {ascension > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-200">
                      Ascension {ascension}
                    </span>
                  </>
                )}
              </div>

              <h3 className="font-serif text-[26px] font-normal leading-tight tracking-[-0.015em] text-white sm:text-[30px] text-balance">
                {manifest.name}
              </h3>

              <p className="text-[13px] text-white/60">{manifest.tagline}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                setDragonSoundEnabled(next);
                if (next) playDragonSound("tap", { force: true });
              }}
              aria-pressed={soundOn}
              aria-label={soundOn ? "Couper le son" : "Activer le son"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.03] text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {soundOn ? (
                <Volume2
                  className="h-4 w-4 text-amber-300"
                  aria-hidden="true"
                />
              ) : (
                <VolumeX
                  className="h-4 w-4 text-white/45"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          {/* Scène 3D centrale respirante et dégagée */}
          <div className="relative my-3 h-[332px] w-full sm:h-[372px]">
            <AnimatePresence>
              {equipFlashNonce > 0 && !reduced && (
                <motion.div
                  key={equipFlashNonce}
                  aria-hidden="true"
                  initial={{ opacity: 0.7, scale: 0.6 }}
                  animate={{ opacity: 0, scale: 1.45 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute left-1/2 top-1/2 -ml-28 -mt-28 h-56 w-56 rounded-full border"
                  style={{ borderColor: stageAccentHex }}
                />
              )}
            </AnimatePresence>

            <Dragon3DViewport
              stage={selectedStage}
              ascension={selectedStage === currentStage ? ascension : 0}
              action={activeAction}
              equippedSlots={displayedSlots}
              highlightSlot={activeHighlightSlot}
              auraFinish={customization.auraFinish}
              locked={!isUnlocked}
              xpProgress={displayedXpProgress}
              interactive
              burstNonce={equipFlashNonce + poseBurstNonce}
              validationNonce={equipFlashNonce + validationPulseNonce}
              onTap={handlePetDragon}
            />

            {/* Mention contextuelle discrète sans boîte lourde */}
            {!isUnlocked && (
              <div className="pointer-events-none absolute left-0 top-1 inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-200/90 tabular-nums">
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  Aperçu verrouillé · Niv. {manifest.minLevel} (
                  {xpNeededForSelected > 0
                    ? `encore ${xpNeededForSelected.toLocaleString("fr-FR")} XP`
                    : formatCompactXpThreshold(manifest.minXp)}
                  )
                </span>
              </div>
            )}
            {isUnlocked &&
              selectedStage === currentStage &&
              evolution.isEvolutionImminent &&
              evolution.nextManifest && (
                <div className="pointer-events-none absolute left-0 top-1 font-mono text-[11px] text-amber-200 tabular-nums">
                  Métamorphose proche ·{" "}
                  {evolution.xpRemainingToNextStage.toLocaleString("fr-FR")} XP
                  → {evolution.nextManifest.shortName}
                </div>
              )}
          </div>

          {/* Barre de commande studio unifiée (postures + indice 360°) */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <div
                role="group"
                aria-label="Posture du dragon"
                className="inline-flex items-center gap-0.5 rounded-lg bg-white/[0.04] p-1"
              >
                {ACTION_CONTROLS.map((act) => {
                  const active = activeAction === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => {
                        setActiveAction(act.id);
                        setPoseBurstNonce((n) => n + 1);
                        if (act.id === "celebrate" || act.id === "roar") {
                          setValidationPulseNonce((n) => n + 1);
                        }
                        playDragonSound(
                          act.id === "celebrate"
                            ? "proud"
                            : act.id === "wrong"
                            ? "encourage"
                            : "click"
                        );
                      }}
                      aria-pressed={active}
                      className={cn(
                        "relative rounded-md px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300",
                        active
                          ? "text-[#0B100E]"
                          : "text-white/65 hover:text-white"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId={
                            reduced ? undefined : `${scopeId}-pose-pill`
                          }
                          transition={
                            reduced ? { duration: 0 } : MOTION_SPRINGS.snappy
                          }
                          className="absolute inset-0 rounded-md bg-white"
                        />
                      )}
                      <span className="relative z-10">{act.label}</span>
                    </button>
                  );
                })}
              </div>

              <span className="font-mono text-[10.5px] text-white/45">
                Cliquer le dragon · Suivi du regard
              </span>
            </div>

            {/* Jauge XP du palier + registre chiffré à filets fins (zéro cartes imbriquées) */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between font-mono text-[11px] tabular-nums text-white/65">
                  <span>
                    <NumberFlow locales="fr-FR" value={xpInCurrentLevel} /> /{" "}
                    {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP ce
                    niveau
                  </span>
                  <span className="font-semibold text-white">
                    {levelProgressPercent}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    initial={reduced ? false : { scaleX: 0 }}
                    animate={{
                      scaleX: Math.max(0.03, levelProgressPercent / 100),
                    }}
                    transition={
                      reduced ? { duration: 0 } : MOTION_SPRINGS.ceremonial
                    }
                    className="h-full w-full origin-left rounded-full"
                    style={{ backgroundColor: stageAccentHex }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-3">
                <div className="pr-3">
                  <p className="font-mono text-[15px] font-semibold tabular-nums text-white">
                    <NumberFlow locales="fr-FR" value={totalXp} />
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/50">XP cumulé</p>
                </div>
                <div className="px-3">
                  <p className="inline-flex items-center gap-1 font-mono text-[15px] font-semibold tabular-nums text-white">
                    <Flame
                      className="h-3.5 w-3.5 text-amber-400"
                      aria-hidden="true"
                    />
                    <NumberFlow locales="fr-FR" value={streakDays} /> j
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/50">
                    Série active
                  </p>
                </div>
                <div className="pl-3">
                  <p className="font-mono text-[15px] font-semibold tabular-nums text-white">
                    NV.
                    <NumberFlow locales="fr-FR" value={nextMilestoneLevel} />
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/50">
                    {ascension > 0 ? "Prochain rang" : "Prochain stade"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ===============================================================
            COLONNE DROITE : INSPECTEUR ARCHITECTURAL (FILETS FINS & AIR)
           =============================================================== */}
        <div className="flex flex-col justify-between gap-6 p-5 sm:p-7">
          {/* 1. Arbre d'évolution 5 stades + Ascension */}
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h4 className="text-[14px] font-semibold tracking-[-0.01em] text-white">
                  Arbre d'évolution
                </h4>
                <p className="mt-0.5 text-[12px] text-white/50">
                  Sélectionne un stade pour explorer son évolution.
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-medium text-white/65 tabular-nums">
                {ascension > 0
                  ? `Ascension ${ascension}`
                  : `Stade ${currentStage} / 5`}
              </span>
            </div>

            <div className="relative pt-1">
              <div
                aria-hidden="true"
                className="absolute left-[8%] right-[8%] top-[22px] h-[2px] rounded-full bg-white/10 min-[420px]:top-[26px] sm:top-[28px]"
              />
              <motion.div
                aria-hidden="true"
                initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: timelineFillRatio }}
                transition={
                  reduced ? { duration: 0 } : MOTION_SPRINGS.ceremonial
                }
                className="absolute left-[8%] top-[22px] h-[2px] w-[84%] origin-left rounded-full bg-emerald-400 min-[420px]:top-[26px] sm:top-[28px]"
              />

              <div className="relative grid grid-cols-6 gap-1">
                {DRAGON_STAGE_MANIFEST.map((st) => {
                  const unlocked = level >= st.minLevel;
                  const selected = selectedStage === st.stage;
                  return (
                    <button
                      key={st.stage}
                      type="button"
                      onClick={() => handleSelectStage(st.stage)}
                      aria-pressed={selected}
                      aria-label={`${st.name}, niveau ${st.minLevel}${
                        unlocked ? ", débloqué" : ", verrouillé"
                      }`}
                      className="group relative flex flex-col items-center gap-1 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      {/* Anneau actif placé HORS du conteneur overflow-hidden afin de ne jamais être coupé */}
                      <span className="relative flex h-9 w-9 items-center justify-center min-[420px]:h-11 min-[420px]:w-11 sm:h-[48px] sm:w-[48px]">
                        {selected && (
                          <motion.span
                            layoutId={
                              reduced ? undefined : `${scopeId}-evo-ring`
                            }
                            transition={
                              reduced ? { duration: 0 } : MOTION_SPRINGS.bouncy
                            }
                            className="pointer-events-none absolute -inset-1 rounded-full border-2 border-amber-300"
                          />
                        )}
                        <span
                          style={{
                            borderColor: selected
                              ? st.rimLightHex
                              : unlocked
                              ? `${st.ambientGlowHex}88`
                              : "rgba(255,255,255,0.14)",
                          }}
                          className={cn(
                            "relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border bg-[#121B17] p-0.5 transition-transform duration-200 group-hover:scale-105 sm:p-1",
                            !unlocked && "opacity-75"
                          )}
                        >
                          <DragonVectorMascot
                            stage={st.stage}
                            equippedSlots={st.signatureSlots}
                            auraFinish={customization.auraFinish}
                            locked={!unlocked}
                            detail="badge"
                            animated={false}
                            className="h-full w-full"
                          />
                          {!unlocked && (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                              <Lock
                                className="h-3 w-3 text-white/85 sm:h-3.5 sm:w-3.5"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="w-full truncate text-center text-[10.5px] font-medium text-white/90">
                        {st.shortName}
                      </span>
                      <span className="font-mono text-[9.5px] tabular-nums text-white/55">
                        NV.{st.minLevel}
                      </span>
                      <span className="font-mono text-[8.5px] tabular-nums text-white/35">
                        {formatCompactXpThreshold(st.minXp)}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setInspectedSlot(null);
                    setInspectedAscension((prev) => !prev);
                    playDragonSound("click");
                  }}
                  aria-pressed={inspectedAscension}
                  aria-label={`Ascension infinie : +1 rang tous les ${ASCENSION_STEP_LEVELS} niveaux après le niveau ${ASCENSION_START_LEVEL}`}
                  className="group flex flex-col items-center gap-1 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full border border-dashed transition-colors min-[420px]:h-11 min-[420px]:w-11 sm:h-[48px] sm:w-[48px]",
                      inspectedAscension || ascension > 0
                        ? "border-amber-300 bg-amber-300/10 text-amber-300"
                        : "border-white/20 text-white/50 group-hover:border-amber-300/60 group-hover:text-amber-200"
                    )}
                  >
                    <InfinityIcon
                      className="h-4 w-4 sm:h-5 sm:w-5"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="w-full truncate text-center text-[10.5px] font-medium text-white/80">
                    Ascension
                  </span>
                  <span className="font-mono text-[9.5px] tabular-nums text-white/55">
                    +{ASCENSION_STEP_LEVELS} NV.
                  </span>
                  <span className="font-mono text-[8.5px] tabular-nums text-white/35">
                    ∞ XP
                  </span>
                </button>
              </div>
            </div>

            {/* Description anatomique & progression XP du stade (sans boîte imbriquée) */}
            <div className="space-y-2.5 border-t border-white/10 pt-3.5">
              <p className="text-[12.5px] leading-relaxed text-white/75">
                <span
                  style={{ color: manifest.rimLightHex }}
                  className="font-semibold"
                >
                  Stade {manifest.romanNumeral} ({manifest.shortName})
                </span>{" "}
                — {manifest.morphologySummary}
              </p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] tabular-nums text-white/55">
                  <span>
                    {selectedStage === currentStage && evolution.nextManifest
                      ? `Vers ${evolution.nextManifest.shortName} · Niv. ${evolution.nextManifest.minLevel}`
                      : isUnlocked
                      ? `Stade débloqué · Seuil ${manifest.minXp.toLocaleString("fr-FR")} XP`
                      : `Requis · Niv. ${manifest.minLevel} · ${manifest.minXp.toLocaleString("fr-FR")} XP`}
                  </span>
                  <span className="font-semibold text-white/85">
                    {Math.round(stageFillRatio * 100)}%
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full origin-left rounded-full transition-transform duration-300"
                    style={{
                      backgroundColor: manifest.rimLightHex,
                      transform: `scaleX(${Math.max(0.03, stageFillRatio)})`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 2. Reliques du dragon activables en direct */}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-[14px] font-semibold tracking-[-0.01em] text-white">
                Reliques du dragon
              </h4>
              <span className="font-mono text-[11px] text-white/50 tabular-nums">
                {activeEquippedSlots.length} / {unlockedSlots.length} actifs
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DRAGON_EQUIPMENT_SLOTS.map((slot) => {
                const unlocked = level >= slot.minLevel;
                const equipped =
                  unlocked && activeEquippedSlots.includes(slot.id);
                const Icon = SLOT_ICONS[slot.id];

                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => handleToggleSlot(slot.id, unlocked)}
                    aria-pressed={equipped}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300",
                      unlocked
                        ? equipped
                          ? "border-amber-300/60 bg-white/[0.06]"
                          : "border-white/10 bg-transparent hover:border-white/25 hover:bg-white/[0.03]"
                        : "border-dashed border-white/10 bg-transparent opacity-60 hover:opacity-80"
                    )}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]"
                      style={
                        equipped
                          ? {
                              borderColor: `${slot.accentHex}70`,
                              color: slot.accentHex,
                            }
                          : undefined
                      }
                    >
                      {unlocked ? (
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Lock
                          className="h-3.5 w-3.5 text-white/45"
                          aria-hidden="true"
                        />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-[12.5px] font-medium text-white">
                          {slot.label}
                        </span>
                        {equipped && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-amber-300"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <span className="mt-0.5 block font-mono text-[10px] text-white/50">
                        {unlocked
                          ? equipped
                            ? "Porté · Retirer"
                            : "Disponible · Porter"
                          : `Débloqué au Niv. ${slot.minLevel}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Finition chromatique + commentaire contextuel */}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12.5px] font-medium text-white/75">
                Teinte de l'aura
              </span>
              <div
                role="group"
                aria-label="Teinte de l'aura du dragon"
                className="flex items-center gap-1"
              >
                {DRAGON_AURA_FINISHES.map((finish) => {
                  const isSelected = customization.auraFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      onClick={() => {
                        setAuraFinish(finish.id);
                        setEquipFlashNonce((n) => n + 1);
                        playDragonSound("click");
                      }}
                      aria-pressed={isSelected}
                      aria-label={finish.label}
                      title={finish.label}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300",
                        isSelected
                          ? "border-white/40 bg-white/10 text-white"
                          : "border-transparent text-white/55 hover:bg-white/[0.04] hover:text-white"
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: finish.swatchHex }}
                      />
                      <span className="hidden sm:inline">{finish.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div aria-live="polite" className="min-h-[20px]">
              <AnimatePresence mode="wait">
                {loreMessage && (
                  <motion.p
                    key={
                      petQuip
                        ? `pet-${petCountRef.current}`
                        : inspectedAscension
                        ? "ascension"
                        : inspectedSlot
                    }
                    initial={reduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -3 }}
                    transition={
                      reduced ? { duration: 0 } : MOTION_SPRINGS.snappy
                    }
                    className="text-[12px] leading-relaxed text-amber-200/90"
                  >
                    {loreMessage}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DragonSanctuaryAtelier;
