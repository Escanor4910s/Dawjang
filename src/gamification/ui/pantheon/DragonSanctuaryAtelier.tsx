// src/gamification/ui/pantheon/DragonSanctuaryAtelier.tsx
// Le Sanctuaire du Dragon : atmosphère unifiée, Arbre d'évolution 100 % synchronisé,
// équipement réactif avec onde de forge et viewport 3D WebGL / 2.5D parallaxe.

import React, { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import {
  Check,
  Crown,
  Flame,
  Gem,
  Infinity as InfinityIcon,
  Lock,
  Rotate3d,
  Scroll,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DRAGON_EQUIPMENT_SLOTS,
  DRAGON_STAGE_MANIFEST,
  computeEvolutionTimelineFill,
  getEquippedSlotsForLevel,
  getStageManifest,
  type DragonEquipmentSlotId,
} from "@/gamification/mascot/dragonStageManifest";
import {
  Dragon3DViewport,
  type Dragon3DAction,
} from "@/gamification/mascot/Dragon3DViewport";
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
  { id: "roar", label: "Flamme" },
  { id: "celebrate", label: "Victoire" },
  { id: "focus", label: "Focus" },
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
  const [viewportMode, setViewportMode] = useState<"3d" | "2.5d">("2.5d");

  useEffect(() => {
    const syncSound = () => setSoundOn(isDragonSoundEnabled());
    window.addEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
    return () => {
      window.removeEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
    };
  }, []);

  const manifest = getStageManifest(selectedStage);
  const isUnlocked = level >= manifest.minLevel;

  const equippedSlots = useMemo<DragonEquipmentSlotId[]>(
    () => getEquippedSlotsForLevel(level),
    [level]
  );

  // N'illumine le dragon que lorsque la relique inspectée est réellement débloquée
  const activeHighlightSlot =
    inspectedSlot && equippedSlots.includes(inspectedSlot)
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

  const handleInspectSlot = (
    slotId: DragonEquipmentSlotId,
    unlocked: boolean
  ) => {
    setInspectedAscension(false);
    setInspectedSlot((prev) => (prev === slotId ? null : slotId));
    if (unlocked) {
      setEquipFlashNonce((n) => n + 1);
      playDragonSound("proud");
    } else {
      playDragonSound("click");
    }
  };

  const loreMessage = inspectedAscension
    ? `Au-delà du niveau ${ASCENSION_START_LEVEL}, ton dragon gagne un rang d'Ascension tous les ${ASCENSION_STEP_LEVELS} niveaux — chaque rang ajoute un cristal en orbite sans plafond.`
    : inspectedSlot
    ? DRAGON_EQUIPMENT_SLOTS.find((s) => s.id === inspectedSlot)?.lore ?? null
    : null;

  return (
    <div className="relative overflow-hidden rounded-[24px] border border-white/10 bg-[#0B120F] text-white shadow-[0_30px_80px_-24px_rgba(0,0,0,0.75)]">
      {/* Lueur atmosphérique globale réactive au stade sélectionné (unifie gauche et droite) */}
      <motion.div
        aria-hidden="true"
        animate={reduced ? undefined : { opacity: [0.55, 0.8, 0.55] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -left-24 -top-24 h-[440px] w-[440px] rounded-full opacity-60 blur-[110px]"
        style={{ background: manifest.ambientGlowHex }}
      />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
        {/* ===============================================================
            COLONNE GAUCHE : SANCTUAIRE 3D / 2.5D SANS CLIPPING
           =============================================================== */}
        <div className="relative flex flex-col justify-between border-b border-white/10 p-5 sm:p-6 lg:border-b-0 lg:border-r">
          {/* En-tête net et complet (zéro texte tronqué) */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-amber-400 px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wide text-amber-950 tabular-nums">
                  NIV. {level}
                </span>
                <span className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] font-medium text-white/80 tabular-nums">
                  Stade {selectedStage} / 5
                </span>
                {ascension > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-amber-200 tabular-nums">
                    <InfinityIcon className="h-3 w-3" aria-hidden="true" />
                    Ascension {ascension}
                  </span>
                )}
              </div>
              <h3 className="font-serif text-[23px] font-normal leading-tight tracking-tight text-white sm:text-[26px]">
                {manifest.name}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-white/65">
                <span className="font-medium text-white/85">{rankTitle}</span>
                <span>{manifest.tagline}</span>
              </div>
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
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white/85 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {soundOn ? (
                <Volume2
                  className="h-4 w-4 text-amber-300"
                  aria-hidden="true"
                />
              ) : (
                <VolumeX
                  className="h-4 w-4 text-white/50"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          {/* Scène centrale */}
          <div className="relative my-2 h-[300px] w-full sm:h-[330px]">
            {/* Onde de forge lors de l'inspection d'un équipement débloqué */}
            <AnimatePresence>
              {equipFlashNonce > 0 && !reduced && (
                <motion.div
                  key={equipFlashNonce}
                  aria-hidden="true"
                  initial={{ opacity: 0.85, scale: 0.55 }}
                  animate={{ opacity: 0, scale: 1.55 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute left-1/2 top-1/2 -ml-28 -mt-28 h-56 w-56 rounded-full border-2"
                  style={{ borderColor: manifest.rimLightHex }}
                />
              )}
            </AnimatePresence>

            <Dragon3DViewport
              stage={selectedStage}
              ascension={selectedStage === currentStage ? ascension : 0}
              action={activeAction}
              equippedSlots={equippedSlots}
              highlightSlot={activeHighlightSlot}
              locked={!isUnlocked}
              onModeChange={setViewportMode}
            />

            {/* Socle lumineux minimaliste */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-1/2 h-9 w-[72%] -translate-x-1/2 rounded-[100%] border border-white/15"
              style={{
                background: `radial-gradient(ellipse at center, ${manifest.ambientGlowHex}40 0%, transparent 72%)`,
                boxShadow: `0 0 36px ${manifest.ambientGlowHex}33`,
              }}
            />

            {/* Indicateur discret d'interaction */}
            <div className="pointer-events-none absolute bottom-1 right-1 inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-[10px] text-white/65 backdrop-blur-md">
              <Rotate3d className="h-3 w-3" aria-hidden="true" />
              <span>
                {viewportMode === "3d"
                  ? "Glisser pour pivoter"
                  : "Incliner au curseur"}
              </span>
            </div>
          </div>

          {/* Sélecteur de postures + barre d'XP GPU */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {ACTION_CONTROLS.map((act) => {
                const active = activeAction === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      setActiveAction(act.id);
                      playDragonSound("click");
                    }}
                    aria-pressed={active}
                    className={cn(
                      "relative rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300",
                      active
                        ? "text-[#09120E]"
                        : "border border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId={reduced ? undefined : `${scopeId}-pose-pill`}
                        transition={
                          reduced ? { duration: 0 } : MOTION_SPRINGS.snappy
                        }
                        className="absolute inset-0 rounded-full bg-white"
                      />
                    )}
                    <span className="relative z-10">{act.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between font-mono text-[11px] tabular-nums text-white/70">
                <span>
                  <NumberFlow locales="fr-FR" value={xpInCurrentLevel} /> /{" "}
                  {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP
                </span>
                <span className="font-semibold text-white">
                  {levelProgressPercent}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  initial={reduced ? false : { scaleX: 0 }}
                  animate={{
                    scaleX: Math.max(0.03, levelProgressPercent / 100),
                  }}
                  transition={
                    reduced ? { duration: 0 } : MOTION_SPRINGS.ceremonial
                  }
                  className="h-full w-full origin-left rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${manifest.ambientGlowHex} 0%, #F5BD41 100%)`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "XP cumulé", value: totalXp, suffix: "" },
                {
                  label: "Série active",
                  value: streakDays,
                  suffix: " j",
                  flame: true,
                },
                {
                  label: ascension > 0 ? "Prochain rang" : "Prochain stade",
                  value: nextMilestoneLevel,
                  prefix: "NV.",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2 text-center"
                >
                  <p className="inline-flex items-center justify-center gap-1 font-mono text-[14px] font-bold tabular-nums text-white">
                    {stat.flame && (
                      <Flame
                        className="h-3.5 w-3.5 text-amber-400"
                        aria-hidden="true"
                      />
                    )}
                    {stat.prefix}
                    <NumberFlow locales="fr-FR" value={stat.value} />
                    {stat.suffix}
                  </p>
                  <p className="mt-0.5 text-[10px] uppercase tracking-wider text-white/50">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ===============================================================
            COLONNE DROITE : ARBRE UNIFIÉ + ÉQUIPEMENT INTERACTIF
           =============================================================== */}
        <div className="flex flex-col justify-between gap-6 bg-white/[0.02] p-5 sm:p-6">
          {/* 1. Arbre d'évolution — portraits 100 % synchronisés avec le modèle de la scène */}
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h4 className="text-[14px] font-semibold text-white">
                  Arbre d'évolution
                </h4>
                <p className="text-[11.5px] text-white/55">
                  Clique un stade pour inspecter sa forme et ses attributs.
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                {ascension > 0
                  ? `Ascension ${ascension}`
                  : `Stade ${currentStage} / 5`}
              </span>
            </div>

            <div className="relative pt-1">
              {/* Conduit lumineux continu */}
              <div
                aria-hidden="true"
                className="absolute left-[8%] right-[8%] top-[22px] h-[3px] rounded-full bg-white/10 min-[420px]:top-[26px] sm:top-[28px]"
              />
              <motion.div
                aria-hidden="true"
                initial={reduced ? false : { scaleX: 0 }}
                animate={{ scaleX: timelineFillRatio }}
                transition={
                  reduced ? { duration: 0 } : MOTION_SPRINGS.ceremonial
                }
                className="absolute left-[8%] top-[22px] h-[3px] w-[84%] origin-left rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-400 min-[420px]:top-[26px] sm:top-[28px]"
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
                      className="group relative flex flex-col items-center gap-1.5 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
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
                            className="pointer-events-none absolute -inset-1 rounded-full border-2 border-amber-300/85 shadow-[0_0_16px_rgba(245,189,65,0.45)]"
                          />
                        )}
                        <span
                          className={cn(
                            "relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 bg-[#111B16] p-0.5 transition-transform duration-200 group-hover:scale-105 sm:p-1",
                            selected
                              ? "border-amber-300"
                              : unlocked
                              ? "border-emerald-400/50"
                              : "border-white/15 opacity-55"
                          )}
                        >
                          <img
                            src={st.portraitUrl}
                            alt={st.name}
                            className={cn(
                              "h-full w-full object-contain",
                              !unlocked && "grayscale brightness-75"
                            )}
                          />
                          {!unlocked && (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                              <Lock
                                className="h-3 w-3 text-white/80 sm:h-3.5 sm:w-3.5"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="w-full truncate text-center text-[10px] font-semibold text-white/90 sm:text-[10.5px]">
                        {st.shortName}
                      </span>
                      <span className="font-mono text-[9px] tabular-nums text-white/50 sm:text-[9.5px]">
                        NV.{st.minLevel}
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
                  className="group flex flex-col items-center gap-1.5 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full border-2 border-dashed transition-colors min-[420px]:h-11 min-[420px]:w-11 sm:h-[48px] sm:w-[48px]",
                      inspectedAscension || ascension > 0
                        ? "border-amber-300 bg-amber-300/15 text-amber-300"
                        : "border-white/20 text-white/50 group-hover:border-amber-300/60 group-hover:text-amber-200"
                    )}
                  >
                    <InfinityIcon
                      className="h-4 w-4 sm:h-5 sm:w-5"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="w-full truncate text-center text-[10px] font-semibold text-white/80 sm:text-[10.5px]">
                    Ascension
                  </span>
                  <span className="font-mono text-[9px] tabular-nums text-white/50 sm:text-[9.5px]">
                    +{ASCENSION_STEP_LEVELS} NV.
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. Arsenal / Équipement réactif avec inspection */}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[14px] font-semibold text-white">
                Équipement & Reliques
              </h4>
              <span className="font-mono text-[11px] text-white/55 tabular-nums">
                {equippedSlots.length} / {DRAGON_EQUIPMENT_SLOTS.length} forgées
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {DRAGON_EQUIPMENT_SLOTS.map((slot) => {
                const unlocked = level >= slot.minLevel;
                const active = inspectedSlot === slot.id;
                const Icon = SLOT_ICONS[slot.id];

                return (
                  <motion.button
                    key={slot.id}
                    type="button"
                    whileHover={reduced ? undefined : { y: -2 }}
                    whileTap={reduced ? undefined : { scale: 0.98 }}
                    transition={
                      reduced ? { duration: 0 } : MOTION_SPRINGS.snappy
                    }
                    onClick={() => handleInspectSlot(slot.id, unlocked)}
                    aria-pressed={active}
                    className={cn(
                      "group relative flex items-center gap-3 overflow-hidden rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300",
                      unlocked
                        ? active
                          ? "border-amber-300/80 bg-amber-400/15"
                          : "border-white/15 bg-white/[0.06] hover:border-amber-300/45 hover:bg-white/[0.09]"
                        : "border-dashed border-white/12 bg-white/[0.02] opacity-65 hover:opacity-85"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105",
                        unlocked
                          ? "text-[#0A130F] shadow-md"
                          : "bg-white/[0.06] text-white/40"
                      )}
                      style={
                        unlocked
                          ? {
                              background: `linear-gradient(135deg, ${slot.accentHex}, #FDE68A)`,
                            }
                          : undefined
                      }
                    >
                      {unlocked ? (
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Lock className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[12.5px] font-semibold text-white">
                          {slot.label}
                        </span>
                        {unlocked && (
                          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300">
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 block font-mono text-[10.5px] text-white/60">
                        {unlocked
                          ? "Équipé — Cliquer pour illuminer"
                          : `Débloqué au NIV. ${slot.minLevel}`}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Panneau lore contextuel accessible (aria-live) */}
            <div aria-live="polite" className="min-h-[1px]">
              <AnimatePresence mode="wait">
                {loreMessage && (
                  <motion.div
                    key={inspectedAscension ? "ascension" : inspectedSlot}
                    initial={reduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -4 }}
                    transition={
                      reduced ? { duration: 0 } : MOTION_SPRINGS.snappy
                    }
                    className="flex items-start gap-2.5 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-3.5 py-2.5 text-[12px] text-amber-100/90"
                  >
                    <Sparkles
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300"
                      aria-hidden="true"
                    />
                    <span>{loreMessage}</span>
                  </motion.div>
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
