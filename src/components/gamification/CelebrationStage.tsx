// src/components/gamification/CelebrationStage.tsx
// Scène Tier 3 unifiée, accessible (Radix Dialog : focus trap + scroll lock),
// garde anti-Entrée/Espace accidentel (550 ms) sans race de 1re frame,
// halo unique, <NumberFlow locales="fr-FR">, audio sur chaque étape et Batch Stepper.

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowRight,
  Award,
  ShieldCheck,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { CelebrationHalo } from "@/components/mascot/CelebrationHalo";
import { DawJangDragonRive } from "@/components/mascot/DawJangDragonRive";
import { BadgeMedallion } from "@/components/gamification/BadgeMedallion";
import { DRAGON_EVOLUTION_STAGES } from "@/components/mascot/DawJangDragonMascot";
import {
  MOTION_SPRINGS,
  RARITY_TOKENS,
  resolveDragonAscension,
  type BadgeRarity,
  type HaloTone,
} from "@/gamification/tokens";
import { playDragonSound } from "@/lib/dragonAudio";
import type { DragonAnnouncementEvent } from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export const DISMISS_GUARD_MS = 550;

export function shouldAllowStageDismiss(
  openedAtMs: number,
  nowMs: number = Date.now()
): boolean {
  return nowMs - openedAtMs >= DISMISS_GUARD_MS;
}

function asRarity(raw?: string): BadgeRarity {
  if (
    raw === "bronze" ||
    raw === "argent" ||
    raw === "or" ||
    raw === "platine" ||
    raw === "obsidienne" ||
    raw === "celeste"
  ) {
    return raw;
  }
  return "or";
}

/** Mappe réellement les 6 raretés existantes via RARITY_TOKENS (supprime le dead-code "royal"). */
export function resolveHaloToneFixed(
  evt: Pick<DragonAnnouncementEvent, "kind" | "badgeRarity">
): HaloTone {
  if (evt.kind === "duelVerdict" || evt.kind === "duelVictory") return "duel";
  if (evt.kind === "badge") {
    return RARITY_TOKENS[asRarity(evt.badgeRarity)].haloTone;
  }
  if (evt.kind === "evolution" || evt.kind === "levelUp") return "gold";
  return "emerald";
}

export interface CelebrationStageProps {
  /** Lot ordonné de récompenses Niveau 3 (ex: [Verdict, Evolution, Badge]) */
  batch: DragonAnnouncementEvent[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onComplete: () => void;
}

export const CelebrationStage: React.FC<CelebrationStageProps> = ({
  batch,
  soundEnabled,
  onToggleSound,
  onComplete,
}) => {
  const reduced = Boolean(useReducedMotion());
  const [step, setStep] = useState(0);
  const open = batch.length > 0;
  const firstBatchId = batch[0]?.id ?? null;

  // Enregistrement synchrone dès l'ouverture (zéro faille de 1re frame avant useEffect)
  const openedAtRef = useRef<number>(0);
  const trackedBatchIdRef = useRef<string | null>(null);
  if (open && trackedBatchIdRef.current !== firstBatchId) {
    trackedBatchIdRef.current = firstBatchId;
    openedAtRef.current = Date.now();
  } else if (!open && trackedBatchIdRef.current !== null) {
    trackedBatchIdRef.current = null;
    openedAtRef.current = 0;
  }

  useLayoutEffect(() => {
    if (!open || typeof document === "undefined") return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && !active.closest('[role="dialog"]')) {
      active.blur();
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [firstBatchId, open]);

  const safeStep = open ? Math.min(step, Math.max(0, batch.length - 1)) : 0;
  const current = open ? batch[safeStep] : null;
  const isLastStep = safeStep >= batch.length - 1;

  const canDismissNow = () => shouldAllowStageDismiss(openedAtRef.current);

  const handleAdvance = () => {
    if (!canDismissNow()) return;
    if (!isLastStep) {
      const nextStep = safeStep + 1;
      const nextEvt = batch[nextStep];
      setStep(nextStep);
      openedAtRef.current = Date.now();
      if (nextEvt) {
        playDragonSound(nextEvt.soundCue, { comboStep: nextEvt.comboCount });
      }
    } else {
      onComplete();
    }
  };

  const stageInfo = current
    ? DRAGON_EVOLUTION_STAGES[current.stage - 1] || DRAGON_EVOLUTION_STAGES[0]
    : null;
  const tone = current ? resolveHaloToneFixed(current) : "emerald";

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && canDismissNow()) {
          onComplete();
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-md" />
        <DialogPrimitive.Content
          data-dialog-custom="true"
          data-dragon-announcer="true"
          data-celebration-mode="modal-less"
          onPointerDownOutside={(e) => {
            e.preventDefault();
            handleAdvance();
          }}
          onInteractOutside={(e) => {
            e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            handleAdvance();
          }}
          className="pointer-events-none fixed inset-0 z-[85] flex flex-col items-center justify-center overflow-hidden px-5 py-8 outline-none"
        >
          {/* UN SEUL halo volumétrique unifié */}
          {current && (
            <CelebrationHalo
              tone={tone}
              variant="screen"
              reducedMotion={reduced}
            />
          )}

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? "Couper le son" : "Activer le son"}
            className="pointer-events-auto fixed right-5 top-5 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <AnimatePresence mode="wait">
            {current && stageInfo && (
              <motion.div
                key={current.id}
                initial={
                  reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 18 }
                }
                animate={
                  reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
                }
                exit={
                  reduced
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.95, y: -14 }
                }
                transition={MOTION_SPRINGS.ceremonial}
                className="pointer-events-auto relative z-10 flex w-full max-w-[500px] flex-col items-center text-center"
              >
                {/* Pilule catégorie + compteur si plusieurs récompenses groupées */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-white backdrop-blur-md">
                    {current.kind === "duelVerdict" ||
                    current.kind === "duelVictory" ? (
                      <Swords
                        className="h-3.5 w-3.5 text-amber-300"
                        aria-hidden="true"
                      />
                    ) : current.kind === "examVerdict" ? (
                      <ShieldCheck
                        className="h-3.5 w-3.5 text-emerald-300"
                        aria-hidden="true"
                      />
                    ) : current.kind === "badge" ? (
                      <Award
                        className="h-3.5 w-3.5 text-amber-300"
                        aria-hidden="true"
                      />
                    ) : (
                      <Trophy
                        className="h-3.5 w-3.5 text-amber-300"
                        aria-hidden="true"
                      />
                    )}
                    <span>{stageInfo.name}</span>
                  </span>

                  {batch.length > 1 && (
                    <span className="rounded-full bg-white/15 px-2.5 py-1 font-mono text-[10.5px] font-bold text-white/90 tabular-nums backdrop-blur-md">
                      {safeStep + 1} / {batch.length}
                    </span>
                  )}
                </div>

                {/* Scène centrale dotLottie + Médaillon éventuel */}
                <div className="relative my-3 flex items-center justify-center gap-2">
                  <div className="h-[220px] w-[220px] drop-shadow-[0_24px_42px_rgba(0,0,0,0.45)] sm:h-[264px] sm:w-[264px]">
                    <DawJangDragonRive
                      stage={current.stage}
                      ascension={resolveDragonAscension(current.level)}
                      mood={current.mood}
                      prop={
                        current.prop ||
                        (current.kind === "evolution" ? "crown" : "trumpet")
                      }
                      isSpeaking
                      triggerType="fanfare"
                      burstNonce={safeStep + 2}
                      interactive
                    />
                  </div>

                  {current.kind === "badge" && (
                    <div className="-ml-8 shrink-0">
                      <BadgeMedallion
                        rarity={asRarity(current.badgeRarity)}
                        category={current.badgeCategory || "qcm"}
                        tier={current.badgeTier || 1}
                        unlocked
                        size="xl"
                        interactiveTilt
                        sheen
                      />
                    </div>
                  )}
                </div>

                {/* Compteur fluide GPU /20 pour Verdict Examen */}
                {current.kind === "examVerdict" &&
                  typeof current.examScore20 === "number" && (
                    <div className="mb-1 font-mono text-[46px] font-bold leading-none text-white tabular-nums">
                      <NumberFlow
                        locales="fr-FR"
                        value={current.examScore20}
                        format={{
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        }}
                      />
                      <span className="ml-1.5 text-[22px] font-medium text-white/70">
                        / 20
                      </span>
                    </div>
                  )}

                {/* Score Duel si applicable */}
                {current.kind === "duelVerdict" &&
                  typeof current.duelMyScore === "number" &&
                  typeof current.duelOpponentScore === "number" && (
                    <div className="mb-1.5 inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/10 px-4 py-1 font-mono text-[14px] font-bold text-white tabular-nums backdrop-blur-md">
                      <span>{current.duelMyScore}</span>
                      <span className="text-amber-300">vs</span>
                      <span className="text-white/75">
                        {current.duelOpponentScore}
                      </span>
                    </div>
                  )}

                <DialogPrimitive.Title className="font-serif text-[30px] leading-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.5)] sm:text-[36px]">
                  {current.title}
                </DialogPrimitive.Title>

                <DialogPrimitive.Description className="mt-1.5 max-w-[38ch] text-[14px] leading-relaxed text-white/85">
                  {current.quip}
                </DialogPrimitive.Description>

                {/* Ruban XP */}
                {typeof current.xpDelta === "number" && current.xpDelta > 0 && (
                  <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 font-mono text-[12px] font-bold text-white tabular-nums backdrop-blur-md">
                    <span>LV.{current.level}</span>
                    <span className="font-sans font-medium text-white/80">
                      {current.rankTitle}
                    </span>
                    <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-white">
                      +<NumberFlow locales="fr-FR" value={current.xpDelta} /> XP
                    </span>
                  </div>
                )}

                {/* Actions tactiles (focus clavier protégé par la garde 550 ms) */}
                <div className="mt-6 flex w-full max-w-[300px] flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleAdvance}
                    className={cn(
                      "inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-b-[4px] border-emerald-900/60 bg-emerald-500 px-6 text-[14.5px] font-semibold text-white shadow-[0_14px_30px_-8px_rgba(16,185,129,0.55)] transition-[transform,background-color] duration-150 hover:bg-emerald-400 active:translate-y-[2px] active:border-b-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/90"
                    )}
                  >
                    <span>
                      {!isLastStep
                        ? "Récompense suivante"
                        : current.primaryActionLabel || "Continuer"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  {batch.length > 1 && !isLastStep && (
                    <button
                      type="button"
                      onClick={() => canDismissNow() && onComplete()}
                      className="h-9 rounded-lg text-[12px] font-medium text-white/75 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                    >
                      Passer tout ({batch.length - safeStep - 1} restante
                      {batch.length - safeStep - 1 > 1 ? "s" : ""})
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default CelebrationStage;
