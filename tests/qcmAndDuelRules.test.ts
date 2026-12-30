// tests/qcmAndDuelRules.test.ts
// Préserve les tests métier essentiels (QCM anti-farming, mentions Examen Blanc, verdicts Duel,
// confettis worker, orbes XP, garde anti-dismiss Tier 3 et halo royal 6 raretés).

import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { playDragonSound, setDragonSoundEnabled } from "../src/lib/dragonAudio";
import {
  DEFAULT_DRAGON_PREFS,
  setDragonPreferences,
} from "../src/lib/dragonPreferences";
import {
  isExamSilentRoute,
  normalizeDragonStance,
  resetAnswerCombo,
  setExamSilentMode,
  subscribeDragonEvents,
  triggerDragonDemo,
  type DragonAnnouncementEvent,
} from "../src/lib/dragonEventBus";
import { DRAGON_MOOD_INDEX } from "../src/components/mascot/DawJangDragonRive";
import {
  cancelActiveConfettiGeysers,
  fireConfettiGeyser,
} from "../src/lib/confettiGeyser";
import {
  emitXpOrbFlight,
  resolveXpOrbCount,
  subscribeXpOrbFlight,
  type XpOrbFlightPayload,
} from "../src/components/mascot/XpOrbFlightLayer";
import {
  resolveHaloToneFixed,
  shouldAllowStageDismiss,
} from "../src/components/gamification/CelebrationStage";
import { BADGE_METALLIC_RARITIES } from "../src/components/gamification/BadgeMedallion";
import { evaluateQcmGamificationOutcome } from "../src/hooks/useQcmSeriesStore";
import {
  emitDuelArenaVerdict,
  emitExamJuryVerdict,
  resolveExamMention,
} from "../src/components/duel/DuelArenaChoreography";

const ROOT = path.resolve(__dirname, "..");

describe("Règles Métier Gamification Studio — Silence Clinique, Audio & Bus", () => {
  beforeEach(() => {
    resetAnswerCombo();
    setDragonPreferences(DEFAULT_DRAGON_PREFS);
    setExamSilentMode(null);
  });

  it("gère le silence dynamique d'Examen Blanc et les cues audio clash/juryStamp", () => {
    expect(normalizeDragonStance("greeting")).toBe("greeting");
    expect(Object.keys(DRAGON_MOOD_INDEX)).toHaveLength(14);

    setDragonSoundEnabled(false);
    expect(playDragonSound("clash")).toBe(false);
    expect(playDragonSound("juryStamp")).toBe(false);

    expect(isExamSilentRoute("/examen-blanc")).toBe(true);
    expect(isExamSilentRoute("/exams/123")).toBe(true);
    expect(isExamSilentRoute("/exam/abc")).toBe(true);
    expect(isExamSilentRoute("/examens-blancs")).toBe(true);

    const fakeDoc = {
      body: { dataset: {} as Record<string, string | undefined> },
    };
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    // @ts-expect-error minimal DOM shim for dynamic exam silence check
    globalThis.document = fakeDoc;
    // @ts-expect-error minimal window shim for pathname check
    globalThis.window = {
      location: { pathname: "/examen-blanc" },
      dispatchEvent: () => true,
    };

    try {
      expect(isExamSilentRoute()).toBe(true);
      setExamSilentMode(false);
      expect(isExamSilentRoute()).toBe(false);
      setExamSilentMode(true);
      expect(isExamSilentRoute()).toBe(true);
      setExamSilentMode(null);
      expect(isExamSilentRoute()).toBe(true);
    } finally {
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
    }
  });

  it("supporte les variantes de démo Tier 3 (duelVictory, examMajor, badgeUnlock)", () => {
    const received: DragonAnnouncementEvent[] = [];
    const unsub = subscribeDragonEvents((evt) => received.push(evt));

    triggerDragonDemo(3, 2, 7, "Externe des Hôpitaux", {
      demoVariant: "examMajor",
    });
    triggerDragonDemo(3, 2, 7, "Externe des Hôpitaux", {
      demoVariant: "duelVictory",
    });
    triggerDragonDemo(3, 2, 7, "Externe des Hôpitaux", {
      demoVariant: "badgeUnlock",
    });

    unsub();

    expect(received).toHaveLength(3);
    expect(received[0].kind).toBe("examVerdict");
    expect(received[0].examMention).toBe("major");
    expect(received[0].examScore20).toBeGreaterThanOrEqual(16);
    expect(received[0].soundCue).toBe("juryStamp");

    expect(received[1].kind).toBe("duelVerdict");
    expect(received[1].duelOutcome).toBe("victory");
    expect(received[1].prop).toBe("trophy");
    expect(received[1].soundCue).toBe("clash");

    expect(received[2].kind).toBe("badge");
    expect(received[2].badgeRarity).toBe("or");
    expect(received[2].soundCue).toBe("badge");
  });
});

describe("Confettis Worker, Orbes XP & Scène Tier 3 Accessible", () => {
  it("déclenche un geyser multi-salves et annule proprement les salves différées", async () => {
    const calls: Array<{
      angle?: number;
      origin?: { x?: number; y?: number };
      startVelocity?: number;
    }> = [];
    const fakeFire = (opts: Record<string, unknown>) => {
      calls.push(
        opts as {
          angle?: number;
          origin?: { x?: number; y?: number };
          startVelocity?: number;
        }
      );
    };

    const cancel = fireConfettiGeyser("levelUp", { emitter: fakeFire });
    expect(calls).toHaveLength(1);
    expect(calls[0].angle).toBe(90);
    expect(calls[0].origin?.x).toBe(0.5);
    expect(calls[0].origin?.y).toBeGreaterThanOrEqual(0.85);
    expect(calls[0].startVelocity).toBeGreaterThanOrEqual(55);

    cancel();
    await new Promise((r) => setTimeout(r, 460));
    expect(calls).toHaveLength(1);

    const fullCalls: unknown[] = [];
    fireConfettiGeyser("evolution", { emitter: (o) => fullCalls.push(o) });
    await new Promise((r) => setTimeout(r, 460));
    expect(fullCalls.length).toBeGreaterThanOrEqual(4);
    cancelActiveConfettiGeysers();
  });

  it("respecte reducedMotion et borne les orbes XP entre 3 et 6", () => {
    const calls: unknown[] = [];
    fireConfettiGeyser("evolution", {
      reducedMotion: true,
      emitter: (o) => calls.push(o),
    });
    expect(calls).toHaveLength(0);

    expect(resolveXpOrbCount(4)).toBe(3);
    expect(resolveXpOrbCount(25)).toBe(4);
    expect(resolveXpOrbCount(90)).toBe(6);

    const received: XpOrbFlightPayload[] = [];
    const unsub = subscribeXpOrbFlight((p) => received.push(p));
    emitXpOrbFlight({ amount: 35, originX: 400, originY: 500, tone: "emerald" });
    unsub();

    expect(received).toHaveLength(1);
    expect(received[0].amount).toBe(35);
    expect(received[0].orbCount).toBeGreaterThanOrEqual(3);
    expect(received[0].orbCount).toBeLessThanOrEqual(6);
  });

  it("protège la fermeture Tier 3 pendant 550 ms et résout correctement les 6 raretés vers HaloTone", () => {
    expect(shouldAllowStageDismiss(1000, 1200)).toBe(false);
    expect(shouldAllowStageDismiss(1000, 1549)).toBe(false);
    expect(shouldAllowStageDismiss(1000, 1550)).toBe(true);

    expect(resolveHaloToneFixed({ kind: "badge", badgeRarity: "bronze" })).toBe(
      "emerald"
    );
    expect(resolveHaloToneFixed({ kind: "badge", badgeRarity: "or" })).toBe(
      "gold"
    );
    expect(
      resolveHaloToneFixed({ kind: "badge", badgeRarity: "obsidienne" })
    ).toBe("royal");
    expect(
      resolveHaloToneFixed({ kind: "badge", badgeRarity: "celeste" })
    ).toBe("royal");
    expect(resolveHaloToneFixed({ kind: "duelVerdict" })).toBe("duel");
    expect(resolveHaloToneFixed({ kind: "evolution" })).toBe("gold");

    expect(Object.keys(BADGE_METALLIC_RARITIES)).toEqual([
      "bronze",
      "argent",
      "or",
      "platine",
      "obsidienne",
      "celeste",
    ]);
  });
});

describe("Règles QCM Anti-Farming, Mentions Examen Blanc & Verdicts Duel", () => {
  it("bloque le double farming XP sur reprise ou Refaire à zéro et note partiellement les QRM", () => {
    const first = evaluateQcmGamificationOutcome({
      questionId: "q1",
      rewardedQuestionIds: [],
      isCorrect: true,
      discordanceScore: 1,
      examMode: false,
    });
    expect(first).toEqual({
      shouldReward: true,
      effectiveCorrect: true,
      partialCredit: false,
      resetCombo: false,
      nextRewardedIds: ["q1"],
    });

    const retry = evaluateQcmGamificationOutcome({
      questionId: "q1",
      rewardedQuestionIds: ["q1"],
      isCorrect: true,
      discordanceScore: 1,
      examMode: false,
    });
    expect(retry.shouldReward).toBe(false);
    expect(retry.nextRewardedIds).toEqual(["q1"]);

    const qrmMid = evaluateQcmGamificationOutcome({
      questionId: "q2",
      rewardedQuestionIds: ["q1"],
      isCorrect: false,
      discordanceScore: 0.5,
      examMode: false,
    });
    expect(qrmMid.shouldReward).toBe(true);
    expect(qrmMid.partialCredit).toBe(true);
    expect(qrmMid.resetCombo).toBe(false);

    const qrmLow = evaluateQcmGamificationOutcome({
      questionId: "q3",
      rewardedQuestionIds: ["q1", "q2"],
      isCorrect: false,
      discordanceScore: 0.2,
      examMode: false,
    });
    expect(qrmLow.shouldReward).toBe(true);
    expect(qrmLow.partialCredit).toBe(true);
    expect(qrmLow.resetCombo).toBe(true);

    const examQ = evaluateQcmGamificationOutcome({
      questionId: "q4",
      rewardedQuestionIds: [],
      isCorrect: true,
      discordanceScore: 1,
      examMode: true,
    });
    expect(examQ.shouldReward).toBe(false);
  });

  it("classe précisément les mentions Examen Blanc (Major >= 16, Admis >= 12, À consolider < 12)", () => {
    expect(resolveExamMention(16.0)).toBe("major");
    expect(resolveExamMention(15.9)).toBe("admis");
    expect(resolveExamMention(12.0)).toBe("admis");
    expect(resolveExamMention(11.9)).toBe("consolider");

    const received: DragonAnnouncementEvent[] = [];
    const unsub = subscribeDragonEvents((e) => received.push(e));

    emitExamJuryVerdict({
      scorePercent: 85,
      level: 7,
      rankTitle: "Externe des Hôpitaux",
      xpDelta: 220,
    });
    emitExamJuryVerdict({
      scorePercent: 65,
      level: 7,
      rankTitle: "Externe des Hôpitaux",
      xpDelta: 150,
    });
    emitExamJuryVerdict({
      scorePercent: 45,
      level: 7,
      rankTitle: "Externe des Hôpitaux",
      xpDelta: 120,
    });

    unsub();

    expect(received).toHaveLength(3);
    expect(received[0]).toMatchObject({
      tier: 3,
      kind: "examVerdict",
      examMention: "major",
      mood: "trumpetFanfare",
      soundCue: "juryStamp",
      bypassExamSilence: true,
    });
    expect(received[1]).toMatchObject({
      tier: 3,
      kind: "examVerdict",
      examMention: "admis",
      mood: "celebrate",
    });
    expect(received[2]).toMatchObject({
      tier: 3,
      kind: "examVerdict",
      examMention: "consolider",
      mood: "proudCoach",
      prop: "stethoscope",
    });
  });

  it("émet les verdicts Duel et vérifie le branchement de Duels, DuelGame, ExamenBlanc, Exams et Dashboard", () => {
    const received: DragonAnnouncementEvent[] = [];
    const unsub = subscribeDragonEvents((e) => received.push(e));

    emitDuelArenaVerdict({
      myScore: 780,
      opponentScore: 540,
      opponentName: "Rival Interne",
      level: 5,
      rankTitle: "Praticien Méthodique",
      xpDelta: 95,
    });
    emitDuelArenaVerdict({
      myScore: 320,
      opponentScore: 610,
      opponentName: "Rival Interne",
      level: 5,
      rankTitle: "Praticien Méthodique",
      xpDelta: 35,
    });

    unsub();

    expect(received).toHaveLength(2);
    expect(received[0]).toMatchObject({
      tier: 3,
      kind: "duelVerdict",
      duelOutcome: "victory",
      prop: "trophy",
      soundCue: "clash",
    });
    expect(received[1]).toMatchObject({
      tier: 3,
      kind: "duelVerdict",
      duelOutcome: "defeat",
      mood: "proudCoach",
    });

    const duelsSrc = fs.readFileSync(
      path.join(ROOT, "src", "pages", "Duels.tsx"),
      "utf8"
    );
    expect(duelsSrc).toContain("recordStudyAction");
    expect(duelsSrc).toContain("emitDuelArenaVerdict");
    expect(duelsSrc).toContain("DuelIntroClash");

    const duelGameSrc = fs.readFileSync(
      path.join(ROOT, "src", "pages", "DuelGame.tsx"),
      "utf8"
    );
    expect(duelGameSrc).toContain("recordStudyAction");
    expect(duelGameSrc).toContain("emitDuelArenaVerdict");
    expect(duelGameSrc).toContain("DuelLiveMomentumHud");

    const ebSrc = fs.readFileSync(
      path.join(ROOT, "src", "pages", "ExamenBlanc.tsx"),
      "utf8"
    );
    expect(ebSrc).toContain("setExamSilentMode");
    expect(ebSrc).toContain("emitExamJuryVerdict");

    const examsSrc = fs.readFileSync(
      path.join(ROOT, "src", "pages", "Exams.tsx"),
      "utf8"
    );
    expect(examsSrc).toContain("setExamSilentMode");
    expect(examsSrc).toContain("emitExamJuryVerdict");
    expect(examsSrc).toContain("examen_blanc_complete");

    const companionDockSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "dashboard", "MomentumCompanionCard.tsx"),
      "utf8"
    );
    expect(companionDockSrc).toContain('data-dragon-xp-target="true"');
    expect(companionDockSrc).toContain('data-dragon-xp-priority="hero"');
  });
});
