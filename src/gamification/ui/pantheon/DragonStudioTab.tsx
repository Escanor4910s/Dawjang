// src/gamification/ui/pantheon/DragonStudioTab.tsx
// Onglet Mon Dragon : Sanctuaire 3D/2.5D unifié (DragonSanctuaryAtelier) + simulateur d'annonces temps réel.

import React, { useState } from "react";
import { Award, Play, Sparkles, Swords, Trophy } from "lucide-react";
import {
  DRAGON_EVOLUTION_STAGES,
  getDragonStageForLevel,
} from "@/components/mascot/DawJangDragonMascot";
import { DragonSanctuaryAtelier } from "@/gamification/ui/pantheon/DragonSanctuaryAtelier";
import {
  dispatchGamificationFeedback,
  scheduleTier3DemoCelebration,
} from "@/gamification/orchestrator/feedbackOrchestrator";
import type { DragonStageNumber } from "@/gamification/tokens";
import { playDragonSound } from "@/lib/dragonAudio";

export interface DragonStudioTabProps {
  level: number;
  rankTitle: string;
  totalXp: number;
  xpInCurrentLevel: number;
  xpRequiredForNextLevel: number;
  levelProgressPercent: number;
  streakDays: number;
  onCloseModal: () => void;
}

export const DragonStudioTab: React.FC<DragonStudioTabProps> = ({
  level,
  rankTitle,
  totalXp,
  xpInCurrentLevel,
  xpRequiredForNextLevel,
  levelProgressPercent,
  streakDays,
  onCloseModal,
}) => {
  const [selectedStage, setSelectedStage] = useState<DragonStageNumber>(
    () => getDragonStageForLevel(level).stage
  );

  const previewStageInfo = DRAGON_EVOLUTION_STAGES[selectedStage - 1];

  const launchTier3Demo = (
    variant: "evolution" | "examMajor" | "duelVictory" | "badgeUnlock"
  ) => {
    playDragonSound("click");
    onCloseModal();
    const targetStage = (
      selectedStage === 1 && variant === "evolution" ? 2 : selectedStage
    ) as DragonStageNumber;
    const prevStage = Math.max(1, targetStage - 1) as DragonStageNumber;
    const demoLevel = Math.max(level, previewStageInfo.minLevel);
    const now = Date.now();

    if (variant === "examMajor") {
      scheduleTier3DemoCelebration({
        id: `demo-exam-${now}`,
        tier: 3,
        kind: "examVerdict",
        mood: "trumpetFanfare",
        prop: "trumpet",
        stage: targetStage,
        level: demoLevel,
        rankTitle,
        title: "Verdict du Jury — Mention Major",
        quip: "Copie magistrale ! Rigueur docimologique confirmée.",
        xpDelta: 220,
        examScore20: 17.5,
        examMention: "major",
        primaryActionLabel: "Consulter le corrigé",
        levelProgressPercent,
        soundCue: "juryStamp",
        bypassExamSilence: true,
        isDemo: true,
        timestamp: now,
      });
    } else if (variant === "duelVictory") {
      scheduleTier3DemoCelebration({
        id: `demo-duel-${now}`,
        tier: 3,
        kind: "duelVerdict",
        mood: "celebrate",
        prop: "trophy",
        stage: targetStage,
        level: demoLevel,
        rankTitle,
        title: "Victoire en Arène !",
        quip: "Rapidité et sang-froid chirurgical du premier au dernier item.",
        xpDelta: 95,
        duelOutcome: "victory",
        duelMyScore: 8,
        duelOpponentScore: 5,
        duelOpponentName: "Interne Rival",
        levelProgressPercent,
        soundCue: "clash",
        bypassExamSilence: true,
        isDemo: true,
        timestamp: now,
      });
    } else if (variant === "badgeUnlock") {
      scheduleTier3DemoCelebration({
        id: `demo-badge-${now}`,
        tier: 3,
        kind: "badge",
        mood: "celebrate",
        prop: "trophy",
        stage: targetStage,
        level: demoLevel,
        rankTitle,
        title: "Lauréat d'Internat VI",
        quip: "Nouvelle distinction gravée au Panthéon — épingle-la sur ta Carte.",
        xpDelta: 450,
        badgeId: "demo-celeste",
        badgeName: "Lauréat d'Internat VI",
        badgeRarity: "celeste",
        badgeCategory: "precision",
        badgeTier: 6,
        levelProgressPercent,
        soundCue: "badge",
        bypassExamSilence: true,
        isDemo: true,
        timestamp: now,
      });
    } else {
      scheduleTier3DemoCelebration({
        id: `demo-evo-${now}`,
        tier: 3,
        kind: "evolution",
        mood: "levelUp",
        prop: "crown",
        stage: targetStage,
        previousStage: prevStage,
        level: demoLevel,
        previousLevel: Math.max(1, demoLevel - 1),
        rankTitle,
        title: `Évolution — Stade ${targetStage}/5`,
        quip: "Métamorphose débloquée — ton Dragon franchit un nouveau cap.",
        xpDelta: 250,
        levelProgressPercent,
        streakDays,
        soundCue: "evolution",
        bypassExamSilence: true,
        isDemo: true,
        timestamp: now,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Sanctuaire unifié 3D WebGL / 2.5D Parallaxe + Arbre + Reliques */}
      <DragonSanctuaryAtelier
        level={level}
        rankTitle={rankTitle}
        totalXp={totalXp}
        xpInCurrentLevel={xpInCurrentLevel}
        xpRequiredForNextLevel={xpRequiredForNextLevel}
        levelProgressPercent={levelProgressPercent}
        streakDays={streakDays}
        selectedStage={selectedStage}
        onSelectedStageChange={setSelectedStage}
      />

      {/* Simulateur connecté à l'orchestrateur temps réel */}
      <div className="space-y-2.5 rounded-2xl border border-border/80 bg-card/70 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-[13px] font-semibold text-foreground">
            Tester les annonces temps réel
          </h4>
          <p className="text-[11.5px] text-muted-foreground">
            Silencieux automatiquement pendant un Examen Blanc jusqu'à la remise
            de copie.
          </p>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                dispatchGamificationFeedback(
                  [
                    {
                      type: "verdict",
                      scope: "general",
                      correct: false,
                      title: "Piège repéré",
                      quip: "Une erreur comprise aujourd'hui vaut +1 point au concours.",
                      xpDelta: 2,
                      stage: selectedStage,
                      level,
                      rankTitle,
                    },
                  ],
                  { isDemo: true }
                )
              }
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <span className="block text-[12px] font-semibold text-foreground">
                  Piège QCM
                </span>
                <span className="block text-[10.5px] text-muted-foreground">
                  Verdict corail
                </span>
              </div>
              <Play
                className="h-3.5 w-3.5 shrink-0 text-rose-500"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() =>
                dispatchGamificationFeedback(
                  [
                    {
                      type: "combo",
                      scope: "qcm",
                      comboCount: 5,
                      xpDelta: 24,
                      stage: selectedStage,
                      level,
                      rankTitle,
                    },
                  ],
                  { isDemo: true }
                )
              }
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <span className="block text-[12px] font-semibold text-foreground">
                  Combo ×5
                </span>
                <span className="block text-[10.5px] text-muted-foreground">
                  Toast et geyser
                </span>
              </div>
              <Play
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() =>
                dispatchGamificationFeedback(
                  [
                    {
                      type: "milestone",
                      kind: "session",
                      title: "Série QCM conclue — 90 %",
                      quip: "La régularité bat toujours le bachotage.",
                      xpDelta: 90,
                      level,
                      rankTitle,
                      progressPct: levelProgressPercent,
                      streakDays,
                      stage: selectedStage,
                    },
                  ],
                  { isDemo: true }
                )
              }
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <span className="block text-[12px] font-semibold text-foreground">
                  Fin de série
                </span>
                <span className="block text-[10.5px] text-muted-foreground">
                  Jalon et barre XP
                </span>
              </div>
              <Play
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => launchTier3Demo("duelVictory")}
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <span className="block text-[12px] font-semibold text-foreground">
                  Victoire Duel
                </span>
                <span className="block text-[10.5px] text-muted-foreground">
                  Arène et confettis
                </span>
              </div>
              <Swords
                className="h-3.5 w-3.5 shrink-0 text-amber-500"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => launchTier3Demo("examMajor")}
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <span className="block text-[12px] font-semibold text-foreground">
                  Verdict Examen
                </span>
                <span className="block text-[10.5px] text-muted-foreground">
                  Note /20 fluide
                </span>
              </div>
              <Trophy
                className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => launchTier3Demo("badgeUnlock")}
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="min-w-0">
                <span className="block text-[12px] font-semibold text-foreground">
                  Badge Céleste
                </span>
                <span className="block text-[10.5px] text-muted-foreground">
                  Halo royal actif
                </span>
              </div>
              <Award
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => launchTier3Demo("evolution")}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-black/25 bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-sm transition-[opacity,transform] duration-100 hover:opacity-90 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Lancer la scène d'évolution et confettis worker</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default DragonStudioTab;
