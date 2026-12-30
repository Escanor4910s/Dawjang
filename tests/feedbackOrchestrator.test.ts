// tests/feedbackOrchestrator.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DomainFeedbackEvent } from "../src/gamification/domain/studyEngine";
import type { DragonAnnouncementEvent } from "../src/lib/dragonEventBus";

const mocks = vi.hoisted(() => ({
  showToast: vi.fn(),
  emitXpOrb: vi.fn(),
  playSound: vi.fn(),
  fireConfetti: vi.fn(() => () => {}),
  isExamSilent: vi.fn(() => false),
  getPrefs: vi.fn(() => ({ intensity: "complete" as const, errorReactions: true })),
  getProfile: vi.fn(() => ({ levelUpAlerts: true })),
}));

vi.mock("../src/components/gamification/GamificationToastSystem", () => ({
  showGamificationVerdictToast: mocks.showToast,
}));

vi.mock("../src/components/mascot/XpOrbFlightLayer", () => ({
  emitXpOrbFlight: mocks.emitXpOrb,
}));

vi.mock("../src/lib/dragonAudio", () => ({
  playDragonSound: mocks.playSound,
}));

vi.mock("../src/gamification/orchestrator/confettiWorker", () => ({
  fireStudioConfetti: mocks.fireConfetti,
}));

vi.mock("../src/lib/dragonEventBus", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/dragonEventBus")>();
  return {
    ...actual,
    isExamSilentRoute: mocks.isExamSilent,
  };
});

vi.mock("../src/lib/dragonPreferences", () => ({
  getDragonPreferences: mocks.getPrefs,
}));

vi.mock("../src/lib/studentProfile", () => ({
  getSavedStudentProfile: mocks.getProfile,
}));

import {
  dispatchGamificationFeedback,
  enqueueTier3Celebration,
  resetFeedbackOrchestrator,
  scheduleTier3DemoCelebration,
  subscribeCelebrationBatches,
  subscribeVerdictDock,
} from "../src/gamification/orchestrator/feedbackOrchestrator";

describe("feedbackOrchestrator — Routage unique, Batching Tier 3 & Silence Examen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    vi.stubGlobal("window", {});
    vi.clearAllMocks();
    resetFeedbackOrchestrator();
    mocks.isExamSilent.mockReturnValue(false);
    mocks.getPrefs.mockReturnValue({ intensity: "complete", errorReactions: true });
    mocks.getProfile.mockReturnValue({ levelUpAlerts: true });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    resetFeedbackOrchestrator();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("regroupe une rafale Tier 3 sur 70 ms en UN seul lot trié (Verdict -> Évolution -> Badge)", () => {
    const receivedBatches: DragonAnnouncementEvent[][] = [];
    const unsub = subscribeCelebrationBatches((batch) => receivedBatches.push(batch));

    // On pousse volontairement dans le désordre : Badge -> Evolution -> ExamVerdict
    dispatchGamificationFeedback([
      {
        type: "badge_unlocked",
        badgeId: "qcm-tier-3",
        badgeName: "Analyste Différentiel III",
        description: "500 réponses justes.",
        rarity: "or",
        category: "qcm",
        tier: 3,
        xpBonus: 210,
        level: 7,
        rankTitle: "Externe des Hôpitaux",
        progressPct: 40,
        stage: 3,
      },
      {
        type: "evolution",
        stage: 3,
        previousStage: 2,
        level: 7,
        previousLevel: 6,
        rankTitle: "Externe des Hôpitaux",
        xpDelta: 220,
        progressPct: 40,
        streakDays: 6,
      },
    ]);

    enqueueTier3Celebration({
      id: "exam-verdict-1",
      tier: 3,
      kind: "examVerdict",
      mood: "trumpetFanfare",
      stage: 3,
      level: 7,
      rankTitle: "Externe des Hôpitaux",
      title: "Mention Major",
      quip: "Copie magistrale.",
      examScore20: 17.5,
      examMention: "major",
      soundCue: "juryStamp",
      timestamp: Date.now(),
    });

    // Avant 70 ms : rien encore émis (en cours de fusion)
    expect(receivedBatches).toHaveLength(0);

    vi.advanceTimersByTime(80);
    unsub();

    expect(receivedBatches).toHaveLength(1);
    expect(receivedBatches[0].map((e) => e.kind)).toEqual([
      "examVerdict",
      "evolution",
      "badge",
    ]);
    expect(mocks.playSound).toHaveBeenCalledWith("juryStamp", {
      comboStep: undefined,
    });
    expect(mocks.fireConfetti).toHaveBeenCalledTimes(1);
  });

  it("route les verdicts QCM vers ExerciseVerdictDock s'il est monté, sinon bascule sur Sonner", () => {
    const verdictEvt: DomainFeedbackEvent = {
      type: "verdict",
      scope: "qcm",
      correct: true,
      title: "Item validé",
      quip: "Réflexe clinique ancré.",
      xpDelta: 8,
      comboCount: 2,
      stage: 2,
      level: 4,
      rankTitle: "Analyste Clinique",
    };

    // 1. Sans Dock abonné -> Sonner prend le relais
    dispatchGamificationFeedback([verdictEvt]);
    expect(mocks.showToast).toHaveBeenCalledTimes(1);

    // 2. Avec Dock abonné -> le Dock reçoit le verdict, Sonner reste silencieux
    const dockListener = vi.fn();
    const unsubDock = subscribeVerdictDock(dockListener);
    mocks.showToast.mockClear();

    dispatchGamificationFeedback([verdictEvt]);
    unsubDock();

    expect(dockListener).toHaveBeenCalledTimes(1);
    expect(dockListener).toHaveBeenCalledWith(
      expect.objectContaining({ correct: true, xpDelta: 8, stage: 2 })
    );
    expect(mocks.showToast).not.toHaveBeenCalled();
  });

  it("coupe strictement orbes XP, combos et verdicts pendant un Examen Blanc actif", () => {
    mocks.isExamSilent.mockReturnValue(true);

    dispatchGamificationFeedback([
      { type: "xp_orb", amount: 8, tone: "emerald" },
      {
        type: "combo",
        scope: "qcm",
        comboCount: 5,
        xpDelta: 8,
        stage: 2,
        level: 4,
        rankTitle: "Analyste Clinique",
      },
      {
        type: "verdict",
        scope: "qcm",
        correct: true,
        title: "QCM",
        quip: "Bien joué",
        xpDelta: 8,
        stage: 2,
        level: 4,
        rankTitle: "Analyste Clinique",
      },
    ]);

    expect(mocks.emitXpOrb).not.toHaveBeenCalled();
    expect(mocks.showToast).not.toHaveBeenCalled();
    expect(mocks.fireConfetti).not.toHaveBeenCalled();
  });

  it("respecte le cooldown anti-spam de 5,5 s sur les réactions d'erreur et la préférence errorReactions", () => {
    const wrongEvt: DomainFeedbackEvent = {
      type: "verdict",
      scope: "qcm",
      correct: false,
      title: "Piège repéré",
      quip: "On note ce détail.",
      xpDelta: 2,
      stage: 1,
      level: 1,
      rankTitle: "Auditeur Libre",
    };

    // 1re erreur -> affichée
    dispatchGamificationFeedback([wrongEvt]);
    expect(mocks.showToast).toHaveBeenCalledTimes(1);

    // 2 s plus tard -> bloquée par le cooldown 5,5 s
    vi.advanceTimersByTime(2000);
    dispatchGamificationFeedback([wrongEvt]);
    expect(mocks.showToast).toHaveBeenCalledTimes(1);

    // 4 s plus tard (total 6 s >= 5,5 s) -> autorisée
    vi.advanceTimersByTime(4000);
    dispatchGamificationFeedback([wrongEvt]);
    expect(mocks.showToast).toHaveBeenCalledTimes(2);

    // Désactivée dans les préférences -> bloquée définitivement
    mocks.getPrefs.mockReturnValue({ intensity: "complete", errorReactions: false });
    vi.advanceTimersByTime(10000);
    dispatchGamificationFeedback([wrongEvt]);
    expect(mocks.showToast).toHaveBeenCalledTimes(2);
  });

  it("autorise les démos du studio ({ isDemo: true }) même en silence Examen / exams_only / errorReactions=false", () => {
    mocks.isExamSilent.mockReturnValue(true);
    mocks.getPrefs.mockReturnValue({ intensity: "exams_only", errorReactions: false });
    mocks.getProfile.mockReturnValue({ levelUpAlerts: false });

    dispatchGamificationFeedback(
      [
        {
          type: "verdict",
          scope: "general",
          correct: false,
          title: "Piège repéré",
          quip: "Démo",
          xpDelta: 2,
          stage: 1,
          level: 1,
          rankTitle: "Auditeur Libre",
        },
        {
          type: "combo",
          scope: "qcm",
          comboCount: 5,
          xpDelta: 24,
          stage: 1,
          level: 1,
          rankTitle: "Auditeur Libre",
        },
      ],
      { isDemo: true }
    );

    expect(mocks.showToast).toHaveBeenCalledTimes(2);
    expect(mocks.fireConfetti).toHaveBeenCalledTimes(1);
  });

  it("conserve les célébrations Tier 3 en attente tant qu'aucun abonné n'est monté puis les vide à l'abonnement", () => {
    enqueueTier3Celebration({
      id: "queued-before-mount",
      tier: 3,
      kind: "levelUp",
      mood: "levelUp",
      stage: 2,
      level: 3,
      rankTitle: "Sémiologiste Junior",
      title: "LV.3",
      quip: "Bravo",
      soundCue: "levelUp",
      timestamp: Date.now(),
    });

    vi.advanceTimersByTime(100);
    expect(mocks.playSound).not.toHaveBeenCalled();
    expect(mocks.fireConfetti).not.toHaveBeenCalled();

    const received: DragonAnnouncementEvent[][] = [];
    const unsub = subscribeCelebrationBatches((batch) => received.push(batch));
    unsub();

    expect(received).toHaveLength(1);
    expect(received[0][0].id).toBe("queued-before-mount");
    expect(mocks.playSound).toHaveBeenCalledWith("levelUp", { comboStep: undefined });
    expect(mocks.fireConfetti).toHaveBeenCalledTimes(1);
  });

  it("scheduleTier3DemoCelebration survit au démontage de la modale Panthéon et déduplique les clics rapides", () => {
    const received: DragonAnnouncementEvent[][] = [];
    const unsub = subscribeCelebrationBatches((batch) => received.push(batch));

    scheduleTier3DemoCelebration(
      {
        id: "demo-1",
        tier: 3,
        kind: "duelVerdict",
        mood: "celebrate",
        stage: 1,
        level: 1,
        rankTitle: "Auditeur Libre",
        title: "Victoire en Arène !",
        quip: "Rapide",
        soundCue: "clash",
        isDemo: true,
        timestamp: Date.now(),
      },
      150
    );
    scheduleTier3DemoCelebration(
      {
        id: "demo-2",
        tier: 3,
        kind: "evolution",
        mood: "levelUp",
        stage: 2,
        level: 3,
        rankTitle: "Sémiologiste Junior",
        title: "Évolution — Stade 2/5",
        quip: "Cap franchi",
        soundCue: "evolution",
        isDemo: true,
        timestamp: Date.now(),
      },
      150
    );

    vi.advanceTimersByTime(140);
    expect(received).toHaveLength(0);

    vi.advanceTimersByTime(100);
    unsub();

    expect(received).toHaveLength(1);
    expect(received[0]).toHaveLength(1);
    expect(received[0][0].id).toBe("demo-2");
    expect(mocks.playSound).toHaveBeenCalledWith("evolution", { comboStep: undefined });
    expect(mocks.fireConfetti).toHaveBeenCalledTimes(1);
  });
});
