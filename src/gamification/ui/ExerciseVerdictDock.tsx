// src/gamification/ui/ExerciseVerdictDock.tsx
// Barre de verdict ancrée en bas d'écran façon Duolingo (pour écrans QCM & Flashcards).

import React, { useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { ArrowRight, CheckCircle2, Flame, ShieldAlert } from "lucide-react";
import { DragonVectorMascot } from "@/gamification/mascot/DragonVectorMascot";
import { MOTION_SPRINGS } from "@/gamification/tokens";
import type { ExerciseVerdictState } from "@/gamification/orchestrator/feedbackOrchestrator";
import { cn } from "@/lib/utils";

export type { ExerciseVerdictState };

export interface ExerciseVerdictDockProps {
  verdict: ExerciseVerdictState | null;
  continueLabel?: string;
  onContinue: () => void;
}

export const ExerciseVerdictDock: React.FC<ExerciseVerdictDockProps> = ({
  verdict,
  continueLabel = "Continuer",
  onContinue,
}) => {
  const reduced = Boolean(useReducedMotion());
  const nonceRef = useRef(0);
  const lastVerdictIdRef = useRef<string | null>(null);
  const [tapNonce, setTapNonce] = useState(0);
  const [dragonHovered, setDragonHovered] = useState(false);
  const [dragonPressed, setDragonPressed] = useState(false);
  if (verdict && verdict.id !== lastVerdictIdRef.current) {
    lastVerdictIdRef.current = verdict.id;
    nonceRef.current += 1;
  }

  return (
    <AnimatePresence>
      {verdict && (
        <motion.section
          key={verdict.id}
          role="region"
          aria-live="polite"
          aria-label={verdict.correct ? "Réponse validée" : "Correction du piège"}
          initial={reduced ? { opacity: 0 } : { y: "100%", opacity: 0.4 }}
          animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { y: "100%", opacity: 0 }}
          transition={MOTION_SPRINGS.snappy}
          className={cn(
            "fixed inset-x-0 bottom-0 z-[65] border-t-2 px-4 py-4 shadow-[0_-18px_48px_-18px_rgba(0,0,0,0.22)] backdrop-blur-xl sm:px-6",
            verdict.correct
              ? "border-emerald-500/40 bg-emerald-50/95 text-emerald-950 dark:bg-[#0D2118]/95 dark:text-emerald-50"
              : "border-rose-500/40 bg-rose-50/95 text-rose-950 dark:bg-[#241115]/95 dark:text-rose-50"
          )}
        >
          <div className="mx-auto flex w-full max-w-[820px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              <button
                type="button"
                onClick={() => setTapNonce((n) => n + 1)}
                onPointerEnter={() => setDragonHovered(true)}
                onPointerLeave={() => {
                  setDragonHovered(false);
                  setDragonPressed(false);
                }}
                onPointerDown={() => setDragonPressed(true)}
                onPointerUp={() => setDragonPressed(false)}
                onPointerCancel={() => setDragonPressed(false)}
                aria-label="Animer le dragon"
                className="h-16 w-16 shrink-0 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <DragonVectorMascot
                  stage={verdict.stage}
                  mood={verdict.correct ? "celebrate" : "wrongWince"}
                  hovered={dragonHovered}
                  pressed={dragonPressed}
                  burstNonce={nonceRef.current + tapNonce}
                  validationNonce={verdict.correct ? nonceRef.current + tapNonce : 0}
                  detail="full"
                />
              </button>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {verdict.correct ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldAlert
                      className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                      aria-hidden="true"
                    />
                  )}
                  <h3 className="text-[15px] font-bold tracking-tight">
                    {verdict.title}
                  </h3>

                  {Boolean(verdict.xpDelta && verdict.xpDelta > 0) && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums",
                        verdict.correct
                          ? "bg-emerald-600/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                          : "bg-rose-600/15 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200"
                      )}
                    >
                      +<NumberFlow value={verdict.xpDelta ?? 0} /> XP
                    </span>
                  )}

                  {Boolean(verdict.comboCount && verdict.comboCount >= 3) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[11px] font-extrabold text-amber-950 tabular-nums">
                      <Flame className="h-3 w-3" aria-hidden="true" />×
                      {verdict.comboCount}
                    </span>
                  )}
                </div>

                <p className="line-clamp-2 text-[13px] leading-snug opacity-85">
                  {verdict.explanation}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onContinue}
              className={cn(
                "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border-b-[3px] px-5 text-[13.5px] font-semibold text-white transition-[transform,background-color] duration-100 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                verdict.correct
                  ? "border-emerald-800 bg-emerald-600 hover:bg-emerald-500"
                  : "border-rose-800 bg-rose-600 hover:bg-rose-500"
              )}
            >
              <span>{continueLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};

export default ExerciseVerdictDock;
