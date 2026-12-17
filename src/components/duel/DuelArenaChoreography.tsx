// src/components/duel/DuelArenaChoreography.tsx
// Module théâtral partagé pour les Duels (3 actes : Intro Clash -> Momentum live -> Verdict sans modale)
// et le Protocole Solennel d'Examen Blanc (Verdict Jury sans modale avec mention /20).

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Flame, Shield, Swords, Zap } from "lucide-react";
import { DawJangDragonMascot } from "@/components/mascot/DawJangDragonMascot";
import { playDragonSound } from "@/lib/dragonAudio";
import {
  emitDragonEvent,
  resolveDragonStageNumber,
  type DuelOutcome,
  type ExamMention,
} from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

/** Barème officiel des mentions pour la cérémonie de verdict Examen Blanc */
export function resolveExamMention(scoreOutOf20: number): ExamMention {
  if (scoreOutOf20 >= 16) return "major";
  if (scoreOutOf20 >= 12) return "admis";
  return "consolider";
}

/**
 * Émet la cérémonie solennelle de Verdict du Jury (Niveau 3 sans modale sur fond flouté)
 * pour ExamenBlanc.tsx et Exams.tsx, avant un éventuel Level-Up ou déblocage de badge.
 */
export function emitExamJuryVerdict(params: {
  scorePercent: number;
  level: number;
  rankTitle: string;
  xpDelta?: number;
  subjectLabel?: string;
  levelProgressPercent?: number;
}): void {
  const clampedPct = Math.max(0, Math.min(100, Math.round(params.scorePercent || 0)));
  const scoreOutOf20 = Number(((clampedPct / 100) * 20).toFixed(1));
  const mention = resolveExamMention(scoreOutOf20);
  const stage = resolveDragonStageNumber(params.level);

  const specByMention: Record<
    ExamMention,
    { title: string; quip: string; mood: "trumpetFanfare" | "celebrate" | "proudCoach"; prop: "trumpet" | "trophy" | "stethoscope" }
  > = {
    major: {
      title: params.subjectLabel ? `Mention Major · ${params.subjectLabel}` : "Verdict du Jury · Mention Major",
      quip: "Copie magistrale ! Maîtrise docimologique et niveau concours confirmés.",
      mood: "trumpetFanfare",
      prop: "trumpet",
    },
    admis: {
      title: params.subjectLabel ? `Copie Admis · ${params.subjectLabel}` : "Verdict du Jury · Admis",
      quip: "Solide copie au-dessus de la barre — quelques ajustements FSRS pour viser Major.",
      mood: "celebrate",
      prop: "trophy",
    },
    consolider: {
      title: params.subjectLabel ? `Bilan clinique · ${params.subjectLabel}` : "Verdict du Jury · À consolider",
      quip: "Chaque piège relevé aujourd'hui sécurise des points décisifs le jour du concours.",
      mood: "proudCoach",
      prop: "stethoscope",
    },
  };

  const spec = specByMention[mention];
  emitDragonEvent({
    tier: 3,
    kind: "examVerdict",
    mood: spec.mood,
    prop: spec.prop,
    presentationMode: "celebration",
    isSpeaking: true,
    triggerType: mention === "consolider" ? "react" : "fanfare",
    stage,
    level: params.level,
    rankTitle: params.rankTitle,
    title: spec.title,
    quip: spec.quip,
    xpDelta: params.xpDelta,
    scorePercent: clampedPct,
    examScore20: scoreOutOf20,
    examMention: mention,
    primaryActionLabel: "Consulter le corrigé détaillé",
    levelProgressPercent: params.levelProgressPercent,
    soundCue: "juryStamp",
    bypassExamSilence: true,
  });
}

/**
 * Émet la cérémonie de Verdict d'Arène (Acte 3 sans modale) pour Duels.tsx et DuelGame.tsx.
 */
export function emitDuelArenaVerdict(params: {
  myScore: number;
  opponentScore: number;
  opponentName: string;
  level: number;
  rankTitle: string;
  xpDelta?: number;
  levelProgressPercent?: number;
}): void {
  const outcome: DuelOutcome =
    params.myScore > params.opponentScore
      ? "victory"
      : params.myScore === params.opponentScore
      ? "draw"
      : "defeat";
  const stage = resolveDragonStageNumber(params.level);

  const isWin = outcome === "victory";
  const isDraw = outcome === "draw";

  emitDragonEvent({
    tier: 3,
    kind: "duelVerdict",
    mood: isWin ? "celebrate" : "proudCoach",
    prop: isWin ? "trophy" : "stethoscope",
    presentationMode: "celebration",
    isSpeaking: true,
    triggerType: isWin ? "fanfare" : "react",
    stage,
    level: params.level,
    rankTitle: params.rankTitle,
    title: isWin
      ? "Victoire nette en Arène !"
      : isDraw
      ? "Égalité parfaite en Arène"
      : "Duel disputé — garde la cadence",
    quip: isWin
      ? `Tu domines ${params.opponentName} en vitesse et en justesse clinique.`
      : isDraw
      ? `Coude à coude face à ${params.opponentName} — la revanche va trancher.`
      : `Bel affrontement face à ${params.opponentName}. Relance une manche pour prendre ta revanche.`,
    xpDelta: params.xpDelta,
    duelOutcome: outcome,
    duelMyScore: params.myScore,
    duelOpponentScore: params.opponentScore,
    duelOpponentName: params.opponentName,
    primaryActionLabel: "Continuer",
    levelProgressPercent: params.levelProgressPercent,
    soundCue: isWin ? "clash" : "proud",
    bypassExamSilence: true,
  });
}

/**
 * ACTE 1 — Intro Clash sans modale (1,8 s, passable d'un clic) avant le début d'un Duel.
 */
export const DuelIntroClash: React.FC<{
  open: boolean;
  myName: string;
  opponentName: string;
  level: number;
  onFinish: () => void;
}> = ({ open, myName, opponentName, level, onFinish }) => {
  const reducedMotion = Boolean(useReducedMotion());
  const [step, setStep] = useState<"3" | "2" | "1" | "CLASH !">("3");

  useEffect(() => {
    if (!open) return;
    if (reducedMotion) {
      const t = setTimeout(onFinish, 350);
      return () => clearTimeout(t);
    }

    setStep("3");
    playDragonSound("tap");
    const t1 = setTimeout(() => {
      setStep("2");
      playDragonSound("tap");
    }, 420);
    const t2 = setTimeout(() => {
      setStep("1");
      playDragonSound("tap");
    }, 840);
    const t3 = setTimeout(() => {
      setStep("CLASH !");
      playDragonSound("clash");
    }, 1260);
    const t4 = setTimeout(() => {
      onFinish();
    }, 1820);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [open, reducedMotion, onFinish]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        role="status"
        aria-live="assertive"
        onClick={onFinish}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-[82] flex cursor-pointer flex-col items-center justify-center bg-slate-950/60 px-6 backdrop-blur-xl select-none"
      >
        <div className="relative flex flex-col items-center text-center">
          <div className="h-44 w-44 sm:h-52 sm:w-52 drop-shadow-[0_18px_36px_rgba(0,0,0,0.5)]">
            <DawJangDragonMascot
              level={level}
              mood="streakFire"
              prop="fireTorch"
              size="xl"
              className="h-44 w-44 sm:h-52 sm:w-52"
            />
          </div>

          <div className="mt-2 flex items-center gap-4 text-white">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-4 py-1 text-[13px] font-semibold backdrop-blur-md">
              <Shield className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              {myName}
            </span>
            <Swords className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-4 py-1 text-[13px] font-semibold backdrop-blur-md">
              {opponentName}
            </span>
          </div>

          <motion.div
            key={step}
            initial={reducedMotion ? undefined : { opacity: 0, scale: 1.45 }}
            animate={reducedMotion ? undefined : { opacity: 1, scale: 1 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 font-mono text-[46px] sm:text-[58px] font-black tracking-tight text-white drop-shadow-[0_8px_24px_rgba(245,189,65,0.55)]"
          >
            {step}
          </motion.div>

          <span className="mt-2 text-[11px] font-medium text-white/60">
            Cliquer pour passer l'intro
          </span>
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
};

/**
 * ACTE 2 — Bandeau Momentum live (tug-of-war + Dragon d'arène réagissant en temps réel).
 */
export const DuelLiveMomentumHud: React.FC<{
  myScore: number;
  opponentScore: number;
  comboCount: number;
  timeLeft: number;
  level: number;
  opponentName?: string;
  className?: string;
}> = ({
  myScore,
  opponentScore,
  comboCount,
  timeLeft,
  level,
  opponentName = "Adversaire",
  className,
}) => {
  const total = myScore + opponentScore;
  const mySharePct = total <= 0 ? 50 : Math.max(12, Math.min(88, Math.round((myScore / total) * 100)));
  const isLeading = myScore > opponentScore;
  const isTrailing = myScore < opponentScore;
  const isUrgent = timeLeft > 0 && timeLeft <= 5;

  const arenaMood =
    comboCount >= 3 || isLeading
      ? "streakFire"
      : isTrailing
      ? "encourage"
      : "focus";

  const statusText =
    comboCount >= 3
      ? `Série ×${comboCount} — tu mets la pression !`
      : isUrgent
      ? "Dernières secondes — verrouille ta réponse !"
      : isLeading
      ? `En tête face à ${opponentName}`
      : isTrailing
      ? "Reste lucide, tu peux renverser la manche"
      : "Égalité tendue — avantage au plus précis";

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-card/95 px-3.5 py-2.5 shadow-sm transition-colors",
        isUrgent ? "border-destructive/60" : "border-border/85",
        className
      )}
    >
      <div className="h-14 w-14 shrink-0">
        <DawJangDragonMascot
          level={level}
          mood={arenaMood}
          prop={comboCount >= 3 ? "fireTorch" : "none"}
          size="md"
          className="h-14 w-14"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground truncate">
            {comboCount >= 3 ? (
              <Flame className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{statusText}</span>
          </span>
          <span className="font-mono text-[11px] font-bold text-muted-foreground tabular-nums shrink-0">
            {mySharePct}% / {100 - mySharePct}%
          </span>
        </div>

        {/* Barre tug-of-war de momentum */}
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full bg-emerald-500 transition-[width] duration-300 ease-out"
            style={{ width: `${mySharePct}%` }}
          />
          <div
            className="h-full bg-amber-500/80 transition-[width] duration-300 ease-out"
            style={{ width: `${100 - mySharePct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
