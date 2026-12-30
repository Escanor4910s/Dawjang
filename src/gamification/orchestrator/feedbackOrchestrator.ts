// src/gamification/orchestrator/feedbackOrchestrator.ts
// Couche 2 — Cerveau UX unique :
// - Regroupe sur une fenêtre de 70 ms les rafales Tier 3 (Verdict -> Évolution -> Level-Up -> Badges)
// - Route les verdicts QCM/Flashcards vers ExerciseVerdictDock s'il est monté, sinon Sonner
// - Applique le silence clinique d'Examen Blanc, les préférences utilisateur et le cooldown d'erreurs (5,5 s)

import type { DomainFeedbackEvent } from "@/gamification/domain/studyEngine";
import { fireStudioConfetti } from "@/gamification/orchestrator/confettiWorker";
import { showGamificationVerdictToast } from "@/components/gamification/GamificationToastSystem";
import { emitXpOrbFlight } from "@/components/mascot/XpOrbFlightLayer";
import { playDragonSound, type DragonSoundCue } from "@/lib/dragonAudio";
import {
  isExamSilentRoute,
  type DragonAnnouncementEvent,
  type DragonStageNumber,
} from "@/lib/dragonEventBus";
import { getDragonPreferences } from "@/lib/dragonPreferences";
import { getSavedStudentProfile } from "@/lib/studentProfile";

export interface ExerciseVerdictState {
  id: string;
  correct: boolean;
  title: string;
  explanation: string;
  xpDelta?: number;
  comboCount?: number;
  stage: DragonStageNumber;
}

type CelebrationBatchListener = (batch: DragonAnnouncementEvent[]) => void;
type VerdictDockListener = (verdict: ExerciseVerdictState | null) => void;

const celebrationListeners = new Set<CelebrationBatchListener>();
const dockListeners = new Set<VerdictDockListener>();

let pendingTier3Buffer: DragonAnnouncementEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingDelayedDemoTimer: ReturnType<typeof setTimeout> | null = null;
let lastWrongShownAt = 0;
let eventSeq = 0;

const TIER3_BATCH_WINDOW_MS = 70;
const WRONG_COOLDOWN_MS = 5500;

/** Priorité d'affichage dans le stepper Tier 3 : Verdict -> Évolution -> Level-Up -> Badges */
function tier3OrderWeight(kind: DragonAnnouncementEvent["kind"]): number {
  switch (kind) {
    case "examVerdict":
    case "duelVerdict":
    case "perfectExam":
    case "duelVictory":
      return 10;
    case "evolution":
      return 20;
    case "levelUp":
      return 30;
    case "badge":
      return 40;
    default:
      return 50;
  }
}

export function subscribeCelebrationBatches(
  listener: CelebrationBatchListener
): () => void {
  celebrationListeners.add(listener);
  if (celebrationListeners.size === 1 && pendingTier3Buffer.length > 0 && !flushTimer) {
    flushTier3Buffer();
  }
  return () => {
    celebrationListeners.delete(listener);
  };
}

/** Réinitialise l'état interne de l'orchestrateur (utile en tests ou lors d'une déconnexion). */
export function resetFeedbackOrchestrator(): void {
  pendingTier3Buffer = [];
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (pendingDelayedDemoTimer) {
    clearTimeout(pendingDelayedDemoTimer);
    pendingDelayedDemoTimer = null;
  }
  lastWrongShownAt = 0;
}

/** Les écrans QCM / Flashcards qui montent <ExerciseVerdictDock /> s'abonnent ici. */
export function subscribeVerdictDock(listener: VerdictDockListener): () => void {
  dockListeners.add(listener);
  return () => {
    dockListeners.delete(listener);
  };
}

function flushTier3Buffer(): void {
  flushTimer = null;
  if (pendingTier3Buffer.length === 0) return;

  // Conserve le lot tant qu'aucune CelebrationStage n'est montée (zéro perte silencieuse)
  if (celebrationListeners.size === 0) {
    if (pendingTier3Buffer.length > 10) {
      pendingTier3Buffer = pendingTier3Buffer.slice(-10);
    }
    return;
  }

  const sorted = [...pendingTier3Buffer].sort(
    (a, b) => tier3OrderWeight(a.kind) - tier3OrderWeight(b.kind)
  );
  pendingTier3Buffer = [];

  const first = sorted[0];
  playDragonSound(first.soundCue, { comboStep: first.comboCount });

  const confettiPreset =
    first.kind === "evolution" ||
    first.kind === "levelUp" ||
    first.kind === "perfectExam" ||
    (first.kind === "examVerdict" && first.examMention !== "consolider")
      ? [
          {
            delayMs: 0,
            options: {
              particleCount: 56,
              angle: 90,
              spread: 42,
              startVelocity: 62,
              origin: { x: 0.5, y: 0.9 },
              colors: ["#28BE80", "#F5BD41", "#E36B42", "#52DA9F", "#FFF1B8"],
            },
          },
          {
            delayMs: 180,
            options: {
              particleCount: 68,
              angle: 90,
              spread: 115,
              startVelocity: 40,
              origin: { x: 0.5, y: 0.48 },
              colors: ["#28BE80", "#F5BD41", "#E36B42", "#52DA9F", "#FFF1B8"],
            },
          },
        ]
      : [
          {
            delayMs: 0,
            options: {
              particleCount: 44,
              angle: 90,
              spread: 76,
              startVelocity: 48,
              origin: { x: 0.5, y: 0.72 },
              colors: ["#28BE80", "#F5BD41", "#FFF1B8"],
            },
          },
        ];

  const shouldSkipConfetti =
    (first.kind === "examVerdict" && first.examMention === "consolider") ||
    (first.kind === "duelVerdict" && first.duelOutcome === "defeat");

  if (!shouldSkipConfetti) {
    fireStudioConfetti(confettiPreset);
  }

  celebrationListeners.forEach((fn) => {
    try {
      fn(sorted);
    } catch {
      // Isole un abonné défaillant
    }
  });
}

/** Permet aussi aux pages Examen Blanc / Duel et à l'Atelier d'injecter leur événement dans le lot Tier 3. */
export function enqueueTier3Celebration(event: DragonAnnouncementEvent): void {
  pendingTier3Buffer.push(event);
  if (!flushTimer) {
    flushTimer = setTimeout(flushTier3Buffer, TIER3_BATCH_WINDOW_MS);
  }
}

/**
 * Planifie une démo Tier 3 au niveau module afin que la fermeture / le démontage
 * immédiat de la modale Panthéon (onCloseModal) n'annule jamais la célébration.
 */
export function scheduleTier3DemoCelebration(
  event: DragonAnnouncementEvent,
  delayMs = 150
): void {
  if (pendingDelayedDemoTimer) {
    clearTimeout(pendingDelayedDemoTimer);
    pendingDelayedDemoTimer = null;
  }
  pendingDelayedDemoTimer = setTimeout(() => {
    pendingDelayedDemoTimer = null;
    enqueueTier3Celebration(event);
  }, Math.max(0, delayMs));
}

function nextId(prefix: string): string {
  eventSeq += 1;
  return `${prefix}-${Date.now()}-${eventSeq}`;
}

function toAnnouncement(
  partial: Omit<DragonAnnouncementEvent, "id" | "timestamp">
): DragonAnnouncementEvent {
  return { ...partial, id: nextId("dj"), timestamp: Date.now() };
}

export function dispatchGamificationFeedback(
  events: DomainFeedbackEvent[],
  options?: { isDemo?: boolean }
): void {
  if (typeof window === "undefined" || events.length === 0) return;
  const isDemo = Boolean(options?.isDemo);
  if (!isDemo && getSavedStudentProfile().levelUpAlerts === false) return;

  const prefs = getDragonPreferences();
  const silentExam = isDemo ? false : isExamSilentRoute();

  for (const evt of events) {
    // 1. Orbes XP GPU
    if (evt.type === "xp_orb") {
      if (!silentExam) {
        emitXpOrbFlight({
          amount: evt.amount,
          originX: evt.origin?.x,
          originY: evt.origin?.y,
          tone: evt.tone,
        });
      }
      continue;
    }

    // 2. Cérémonies Tier 3 (toujours groupées en un seul stepper)
    if (
      evt.type === "evolution" ||
      evt.type === "level_up" ||
      evt.type === "badge_unlocked" ||
      evt.type === "perfect_exam" ||
      evt.type === "duel_victory"
    ) {
      if (evt.type === "evolution") {
        enqueueTier3Celebration(
          toAnnouncement({
            tier: 3,
            kind: "evolution",
            mood: "levelUp",
            prop: "crown",
            presentationMode: "celebration",
            isSpeaking: true,
            stage: evt.stage,
            previousStage: evt.previousStage,
            level: evt.level,
            previousLevel: evt.previousLevel,
            rankTitle: evt.rankTitle,
            title: `Évolution — Stade ${evt.stage}/5`,
            quip: "Métamorphose validée : ton Dragon grandit avec ta maîtrise.",
            xpDelta: evt.xpDelta,
            levelProgressPercent: evt.progressPct,
            streakDays: evt.streakDays,
            soundCue: "evolution",
            bypassExamSilence: true,
          })
        );
      } else if (evt.type === "level_up") {
        enqueueTier3Celebration(
          toAnnouncement({
            tier: 3,
            kind: "levelUp",
            mood: "levelUp",
            prop: "trumpet",
            presentationMode: "celebration",
            isSpeaking: true,
            stage: evt.stage,
            level: evt.level,
            previousLevel: evt.previousLevel,
            rankTitle: evt.rankTitle,
            title: `Palier LV.${evt.level} — ${evt.rankTitle}`,
            quip: "Nouveau grade académique franchi.",
            xpDelta: evt.xpDelta,
            levelProgressPercent: evt.progressPct,
            streakDays: evt.streakDays,
            soundCue: "levelUp",
            bypassExamSilence: true,
          })
        );
      } else if (evt.type === "badge_unlocked") {
        enqueueTier3Celebration(
          toAnnouncement({
            tier: 3,
            kind: "badge",
            mood: "celebrate",
            prop: "trophy",
            presentationMode: "celebration",
            isSpeaking: true,
            stage: evt.stage,
            level: evt.level,
            rankTitle: evt.rankTitle,
            title: evt.badgeName,
            quip: evt.description,
            xpDelta: evt.xpBonus,
            badgeId: evt.badgeId,
            badgeName: evt.badgeName,
            badgeRarity: evt.rarity,
            badgeCategory: evt.category,
            badgeTier: evt.tier,
            levelProgressPercent: evt.progressPct,
            soundCue: "badge",
            bypassExamSilence: true,
          })
        );
      } else if (evt.type === "perfect_exam") {
        enqueueTier3Celebration(
          toAnnouncement({
            tier: 3,
            kind: "perfectExam",
            mood: "celebrate",
            prop: "trumpet",
            presentationMode: "celebration",
            isSpeaking: true,
            stage: evt.stage,
            level: evt.level,
            rankTitle: evt.rankTitle,
            title: evt.title,
            quip: "Copie magistrale — rigueur niveau concours.",
            xpDelta: evt.xpDelta,
            scorePercent: evt.scorePercent,
            levelProgressPercent: evt.progressPct,
            streakDays: evt.streakDays,
            soundCue: "levelUp",
            bypassExamSilence: true,
          })
        );
      } else if (evt.type === "duel_victory") {
        enqueueTier3Celebration(
          toAnnouncement({
            tier: 3,
            kind: "duelVictory",
            mood: "celebrate",
            prop: "trophy",
            presentationMode: "celebration",
            isSpeaking: true,
            stage: evt.stage,
            level: evt.level,
            rankTitle: evt.rankTitle,
            title: evt.title,
            quip: "Rapidité et justesse : victoire nette dans l'Arène.",
            xpDelta: evt.xpDelta,
            levelProgressPercent: evt.progressPct,
            streakDays: evt.streakDays,
            soundCue: "clash",
            bypassExamSilence: true,
          })
        );
      }
      continue;
    }

    // Respect du mode Examen Blanc & préférences granulaires pour Tier 1 / Tier 2
    if (!isDemo && prefs.intensity === "exams_only") continue;
    if (!isDemo && silentExam && !(evt.type === "milestone" && evt.bypassExamSilence)) {
      continue;
    }

    // 3. Jalons Tier 2 -> Sonner enrichi (avec barre scaleX + NumberFlow)
    if (evt.type === "milestone") {
      const soundCue: DragonSoundCue =
        evt.kind === "encourage"
          ? "encourage"
          : evt.kind === "dailyProtocolClear"
          ? "badge"
          : evt.kind === "courseMastered"
          ? "proud"
          : "session";
      playDragonSound(soundCue);
      showGamificationVerdictToast(
        toAnnouncement({
          tier: 2,
          kind: evt.kind,
          mood:
            evt.kind === "streak"
              ? "streakFire"
              : evt.kind === "encourage"
              ? "wrongWince"
              : "celebrate",
          prop: evt.kind === "studyBlock" ? "checklist" : "none",
          stage: evt.stage,
          level: evt.level,
          rankTitle: evt.rankTitle,
          title: evt.title,
          quip: evt.quip,
          xpDelta: evt.xpDelta,
          levelProgressPercent: evt.progressPct,
          streakDays: evt.streakDays,
          soundCue,
        })
      );
      continue;
    }

    if (!isDemo && prefs.intensity === "discrete") continue;

    // 4. Combos -> Sonner compact sombre + confettis légers dès ×5
    if (evt.type === "combo") {
      playDragonSound("combo", { comboStep: evt.comboCount });
      if (evt.comboCount >= 5) {
        fireStudioConfetti([
          {
            delayMs: 0,
            options: {
              particleCount: evt.comboCount >= 8 ? 42 : 26,
              angle: 90,
              spread: 58,
              startVelocity: 50,
              origin: { x: 0.5, y: 0.88 },
              colors: ["#28BE80", "#F5BD41", "#E36B42"],
            },
          },
        ]);
      }
      showGamificationVerdictToast(
        toAnnouncement({
          tier: 1,
          kind: "combo",
          mood: "streakFire",
          prop: "fireTorch",
          stage: evt.stage,
          level: evt.level,
          rankTitle: evt.rankTitle,
          title: `Combo ×${evt.comboCount}`,
          quip:
            evt.comboCount >= 10
              ? `×${evt.comboCount} d'affilée sans trembler ! Niveau major.`
              : "Enchaînement impeccable — garde le tempo.",
          xpDelta: evt.xpDelta,
          comboCount: evt.comboCount,
          soundCue: "combo",
        })
      );
      continue;
    }

    // 5. Verdicts Tier 1 -> Dock ancré façon Duolingo si monté, sinon Sonner propre
    if (evt.type === "verdict") {
      if (!evt.correct && !isDemo) {
        if (!prefs.errorReactions) continue;
        const now = Date.now();
        if (now - lastWrongShownAt < WRONG_COOLDOWN_MS) continue;
        lastWrongShownAt = now;
      }
      playDragonSound(evt.correct ? "xp" : "encourage");
      if (dockListeners.size > 0 && evt.scope !== "general") {
        const payload: ExerciseVerdictState = {
          id: nextId("verdict"),
          correct: evt.correct,
          title: evt.title,
          explanation: evt.quip,
          xpDelta: evt.xpDelta,
          comboCount: evt.comboCount,
          stage: evt.stage as DragonStageNumber,
        };
        dockListeners.forEach((fn) => fn(payload));
      } else {
        showGamificationVerdictToast(
          toAnnouncement({
            tier: 1,
            kind: evt.correct ? "xp" : "encourage",
            mood: evt.correct ? "celebrate" : "wrongWince",
            stage: evt.stage,
            level: evt.level,
            rankTitle: evt.rankTitle,
            title: evt.title,
            quip: evt.quip,
            xpDelta: evt.xpDelta,
            comboCount: evt.comboCount,
            soundCue: evt.correct ? "xp" : "encourage",
          })
        );
      }
    }
  }
}
