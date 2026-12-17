import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  DRAGON_RIG_ASSET_PATHS,
  DRAGON_RIG_BASE_PATH,
} from "../src/contexts/DragonRiveContext";
import {
  playDragonSound,
  setDragonSoundEnabled,
} from "../src/lib/dragonAudio";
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
import {
  DRAGON_AUTONOMOUS_BEHAVIORS,
  STAGE_WING_SCALES,
  createDragonRigTimeline,
  pickNextAutonomousBehavior,
  type AutonomousBehavior,
} from "../src/lib/dragonChoreography";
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
import { shouldAllowBackdropDismiss } from "../src/components/mascot/DragonAnnouncerStage";
import { BADGE_METALLIC_RARITIES } from "../src/components/gamification/BadgeMedallion";
import {
  recordStudyAction,
  USER_GAMIFICATION_KEY,
} from "../src/hooks/useGamification";
import { evaluateQcmGamificationOutcome } from "../src/hooks/useQcmSeriesStore";
import {
  emitDuelArenaVerdict,
  emitExamJuryVerdict,
  resolveExamMention,
} from "../src/components/duel/DuelArenaChoreography";

const ROOT = path.resolve(__dirname, "..");

describe("Studio Gamification Open-Source Overhaul — Task 1 (Assets, Zero-WASM Context, Audio & Event Bus)", () => {
  beforeEach(() => {
    resetAnswerCombo();
    setDragonPreferences(DEFAULT_DRAGON_PREFS);
    setExamSilentMode(null);
  });

  it("ships all 13 transparent anatomical Dragon WebP sprites in public/images/dragon-rig/ and drops Rive WASM from DragonRiveContext", () => {
    expect(DRAGON_RIG_BASE_PATH).toBe("/images/dragon-rig");
    const keys = Object.keys(DRAGON_RIG_ASSET_PATHS);
    expect(keys).toHaveLength(13);

    for (const relUrl of Object.values(DRAGON_RIG_ASSET_PATHS)) {
      expect(relUrl.startsWith("/images/dragon-rig/")).toBe(true);
      const diskPath = path.join(ROOT, "public", relUrl.replace(/^\//, ""));
      expect(fs.existsSync(diskPath)).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(2000);
    }

    const ctxSrc = fs.readFileSync(
      path.join(ROOT, "src", "contexts", "DragonRiveContext.tsx"),
      "utf8"
    );
    expect(ctxSrc).not.toContain("@rive-app");
    expect(ctxSrc).not.toContain("rive.wasm");
  });

  it("adds greeting stance, clash/juryStamp audio cues, and dynamic exam silence toggling", () => {
    expect(normalizeDragonStance("greeting")).toBe("greeting");

    setDragonSoundEnabled(false);
    expect(playDragonSound("clash")).toBe(false);
    expect(playDragonSound("juryStamp")).toBe(false);

    // Static route check stays intact for existing tests
    expect(isExamSilentRoute("/examen-blanc")).toBe(true);
    expect(isExamSilentRoute("/exams/123")).toBe(true);
    expect(isExamSilentRoute("/exam/abc")).toBe(true);
    expect(isExamSilentRoute("/examens-blancs")).toBe(true);

    // Dynamic override via setExamSilentMode(true | false | null)
    const fakeDoc = { body: { dataset: {} as Record<string, string | undefined> } };
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    // @ts-expect-error minimal DOM shim for dynamic exam silence check
    globalThis.document = fakeDoc;
    // @ts-expect-error minimal window shim for pathname check
    globalThis.window = { location: { pathname: "/examen-blanc" }, dispatchEvent: () => true };

    try {
      // Unset -> falls back to URL prefix
      expect(isExamSilentRoute()).toBe(true);
      // Explicitly inactive (e.g. composer/archives on /examen-blanc) -> unlocked!
      setExamSilentMode(false);
      expect(isExamSilentRoute()).toBe(false);
      // Explicitly active (active exam running) -> locked!
      setExamSilentMode(true);
      expect(isExamSilentRoute()).toBe(true);
      // Reset to null -> falls back to route prefix again
      setExamSilentMode(null);
      expect(isExamSilentRoute()).toBe(true);
    } finally {
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
    }
  });

  it("supports extended Tier 3 demo variants (duelVictory, examMajor, badgeUnlock)", () => {
    const received: DragonAnnouncementEvent[] = [];
    const unsub = subscribeDragonEvents((evt) => received.push(evt));

    triggerDragonDemo(3, 2, 7, "Externe des Hôpitaux", { demoVariant: "examMajor" });
    triggerDragonDemo(3, 2, 7, "Externe des Hôpitaux", { demoVariant: "duelVictory" });
    triggerDragonDemo(3, 2, 7, "Externe des Hôpitaux", { demoVariant: "badgeUnlock" });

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

describe("Studio Gamification Open-Source Overhaul — Task 2 (Full-Body Dragon Puppet & Zero-WASM Façade)", () => {
  it("picks autonomous living micro-behaviors without repeating the same behavior twice consecutively", () => {
    expect(DRAGON_AUTONOMOUS_BEHAVIORS).toEqual([
      "curiousTilt",
      "wingStretch",
      "playfulHop",
      "emberSneeze",
      "glanceAndDoubleBlink",
      "happyTailWag",
    ]);

    let last: AutonomousBehavior | null = null;
    for (let i = 0; i < 60; i++) {
      const next = pickNextAutonomousBehavior(last, () => ((i * 37) % 100) / 100);
      expect(next).not.toBe(last);
      expect(DRAGON_AUTONOMOUS_BEHAVIORS).toContain(next);
      last = next;
    }
  });

  it("scales wing prominence strictly across evolution stages 1..5 and registers all 14 Dragon moods", () => {
    expect(STAGE_WING_SCALES[1]).toBe(0.88);
    expect(STAGE_WING_SCALES[5]).toBe(1.24);
    expect(STAGE_WING_SCALES[1]).toBeLessThan(STAGE_WING_SCALES[2]);
    expect(STAGE_WING_SCALES[2]).toBeLessThan(STAGE_WING_SCALES[3]);
    expect(STAGE_WING_SCALES[3]).toBeLessThan(STAGE_WING_SCALES[4]);
    expect(STAGE_WING_SCALES[4]).toBeLessThan(STAGE_WING_SCALES[5]);

    expect(Object.keys(DRAGON_MOOD_INDEX)).toHaveLength(14);
    expect(DRAGON_MOOD_INDEX.greeting).toBeDefined();
  });

  it("strips all @rive-app runtime imports from DawJangDragonRive and tears down GSAP timelines cleanly on unmount", () => {
    const facadeSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "mascot", "DawJangDragonRive.tsx"),
      "utf8"
    );
    expect(facadeSrc).not.toContain("@rive-app");
    expect(facadeSrc).toContain("DawJangDragonPuppet");

    const puppetSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "mascot", "DawJangDragonPuppet.tsx"),
      "utf8"
    );
    expect(puppetSrc).toContain('data-dragon-runtime="puppet"');
    expect(puppetSrc).toContain("IntersectionObserver");
    expect(puppetSrc).toContain("useReducedMotion");

    // Empty refs object (e.g. headless Node or mid-unmount) must return a safe idempotent cleanup
    const cleanup = createDragonRigTimeline(
      {
        root: null,
        body: null,
        head: null,
        torso: null,
        nearWing: null,
        farWing: null,
        nearArm: null,
        farArm: null,
        tail: null,
        leftBrow: null,
        rightBrow: null,
        leftUpperLid: null,
        rightUpperLid: null,
        leftPupil: null,
        rightPupil: null,
        fireBreath: null,
        halo: null,
        aura: null,
        shadow: null,
        propFront: null,
        scarf: null,
        sparkGroup: null,
        zzzGroup: null,
      },
      "idle",
      { stage: 2, isSpeaking: false, allowMicroBehaviors: true }
    );
    expect(typeof cleanup).toBe("function");
    expect(() => cleanup()).not.toThrow();
    expect(() => cleanup()).not.toThrow();
  });
});

describe("Studio Gamification Open-Source Overhaul — Task 3 (Confetti Geyser & Flying XP Orbs)", () => {
  it("fires a 3-wave bottom-center upward Confetti Geyser on levelUp and cancels delayed waves cleanly", async () => {
    const calls: Array<{ angle?: number; origin?: { x?: number; y?: number }; startVelocity?: number }> = [];
    const fakeFire = (opts: Record<string, unknown>) => {
      calls.push(opts as { angle?: number; origin?: { x?: number; y?: number }; startVelocity?: number });
    };

    const cancel = fireConfettiGeyser("levelUp", { emitter: fakeFire });
    // Wave 1 fires immediately as a focused bottom-center upward column
    expect(calls).toHaveLength(1);
    expect(calls[0].angle).toBe(90);
    expect(calls[0].origin?.x).toBe(0.5);
    expect(calls[0].origin?.y).toBeGreaterThanOrEqual(0.85);
    expect(calls[0].startVelocity).toBeGreaterThanOrEqual(55);

    // Cancelling immediately suppresses waves 2 & 3 (Review Focus #4)
    cancel();
    await new Promise((r) => setTimeout(r, 460));
    expect(calls).toHaveLength(1);

    // Running uncanceled fires all 3+ bursts (column -> mid-air bloom -> twin side plumes)
    const fullCalls: unknown[] = [];
    fireConfettiGeyser("evolution", { emitter: (o) => fullCalls.push(o) });
    await new Promise((r) => setTimeout(r, 460));
    expect(fullCalls.length).toBeGreaterThanOrEqual(4);
    cancelActiveConfettiGeysers();
  });

  it("respects reducedMotion by emitting zero confetti bursts", () => {
    const calls: unknown[] = [];
    fireConfettiGeyser("evolution", {
      reducedMotion: true,
      emitter: (o) => calls.push(o),
    });
    expect(calls).toHaveLength(0);
  });

  it("emits flying XP orb payloads cleanly with clamped orb counts (3..6)", () => {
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
});

describe("Studio Gamification Open-Source Overhaul — Tasks 4 & 5 (Modal-less Stage, Sequential Queue & Metallic Medallions)", () => {
  it("guards modal-less Tier 3 backdrop dismiss for 450ms and removes the SaaS modal card box", () => {
    expect(shouldAllowBackdropDismiss(1000, 1200)).toBe(false);
    expect(shouldAllowBackdropDismiss(1000, 1449)).toBe(false);
    expect(shouldAllowBackdropDismiss(1000, 1450)).toBe(true);

    const stageSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "mascot", "DragonAnnouncerStage.tsx"),
      "utf8"
    );
    expect(stageSrc).not.toContain("rounded-[28px] border border-border bg-card");
    expect(stageSrc).toContain("backdrop-blur-xl");
    expect(stageSrc).toContain("fireConfettiGeyser");
    expect(stageSrc).toContain("BadgeMedallion");
  });

  it("queues Level-Up followed by Badge unlock (all 6 rarities at Tier 3) sequentially without swallowing either", () => {
    // Minimal localStorage + window shim so recordStudyAction runs deterministically in Node
    const store = new Map<string, string>();
    // Seed 290 XP (just 10 XP below Level 2 = 300 XP) with 0 QCM solved so 1st QCM session triggers Level-Up + Badge!
    store.set(
      USER_GAMIFICATION_KEY,
      JSON.stringify({
        xp: 290,
        totalXp: 290,
        level: 1,
        nextLevelXp: 300,
        streak: 0,
        currentStreak: 0,
        longestStreak: 0,
        metrics: {
          streakDays: 0,
          longestStreak: 0,
          lastStudyDate: null,
          qcmSolved: 0,
          qcmCorrect: 0,
          perfectSeries: 0,
          examensBlancsCompleted: 0,
          summariesCreated: 0,
          coursesAdded: 0,
          flashcardsMastered: 0,
          infiniteStreak: 0,
          currentInfiniteStreak: 0,
          duelsWon: 1,
          duelsPlayed: 1,
          subjectsExplored: [],
          fastAnswers: 0,
        },
        unlockedBadgeIds: [],
        unlockedBadgeDates: {},
        pinnedBadgeIds: [],
      })
    );

    const prevWin = globalThis.window;
    const prevLs = globalThis.localStorage;
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    };
    // @ts-expect-error minimal browser globals shim for pure Node test
    globalThis.localStorage = fakeStorage;
    // @ts-expect-error minimal window shim
    globalThis.window = {
      localStorage: fakeStorage,
      location: { pathname: "/qcm" },
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    const received: DragonAnnouncementEvent[] = [];
    const unsub = subscribeDragonEvents((evt) => received.push(evt));
    try {
      // Action 1: complete a Duel with deferVerdictToPage so Duel page emits its Verdict without duplicate duelVictory,
      // while Level-Up (290 + 95 >= 300) AND first duel/streak badge unlock both emit at Tier 3 in order!
      recordStudyAction({
        type: "duel_complete",
        won: true,
        deferVerdictToPage: true,
      });
    } finally {
      unsub();
      globalThis.window = prevWin;
      globalThis.localStorage = prevLs;
    }

    const tier3Events = received.filter((e) => e.tier === 3);
    expect(tier3Events.some((e) => e.kind === "duelVictory")).toBe(false);
    expect(tier3Events.some((e) => e.kind === "levelUp")).toBe(true);
    expect(tier3Events.some((e) => e.kind === "badge")).toBe(true);
    const levelIdx = tier3Events.findIndex((e) => e.kind === "levelUp");
    const badgeIdx = tier3Events.findIndex((e) => e.kind === "badge");
    expect(levelIdx).toBeLessThan(badgeIdx);
  });

  it("ships 6 metallic/enamel BadgeMedallion rarities and enriches Panthéon demo controls", () => {
    expect(Object.keys(BADGE_METALLIC_RARITIES)).toEqual([
      "bronze",
      "argent",
      "or",
      "platine",
      "obsidienne",
      "celeste",
    ]);

    const medallionSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "gamification", "BadgeMedallion.tsx"),
      "utf8"
    );
    expect(medallionSrc).toContain("<linearGradient");
    expect(medallionSrc).toContain("badge-medallion-sheen");

    const badgeDisplaySrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "gamification", "BadgeDisplay.tsx"),
      "utf8"
    );
    expect(badgeDisplaySrc).toContain("DistinctionHeraldicEmblem");
    expect(badgeDisplaySrc).toContain("BadgeMedallion");
    expect(badgeDisplaySrc).toContain('demoVariant: "duelVictory"');
    expect(badgeDisplaySrc).toContain('demoVariant: "examMajor"');
    expect(badgeDisplaySrc).toContain('id: "greeting"');
  });
});

describe("Studio Gamification Open-Source Overhaul — Task 6 (Dashboard Living Welcome Stage)", () => {
  it("promotes the Dashboard Dragon to a freestanding lg stage with session greeting and XP orb target", () => {
    const bannerSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "dashboard", "DashboardHeroBanner.tsx"),
      "utf8"
    );
    expect(bannerSrc).toContain("DASHBOARD_GREETING_SESSION_KEY");
    expect(bannerSrc).toContain('size="lg"');
    expect(bannerSrc).toContain('"greeting"');
    expect(bannerSrc).toContain('data-dragon-xp-target="true"');
    expect(bannerSrc).not.toContain("shadow-xs");
    expect(bannerSrc).not.toContain("bg-card/98");

    const dashSrc = fs.readFileSync(
      path.join(ROOT, "src", "pages", "Dashboard.tsx"),
      "utf8"
    );
    expect(dashSrc).toContain("fireConfettiGeyser");
  });
});

describe("Studio Gamification Open-Source Overhaul — Task 7 (/qcm ConstructeurQCM Anti-Farming & QRM)", () => {
  it("blocks duplicate XP/combo farming on retry or Refaire à zéro and scores partial QRM nuancedly", () => {
    // 1. First exact answer -> reward & record questionId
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

    // 2. Retrying q1 (already rewarded) -> blocked! (Review Focus #3)
    const retry = evaluateQcmGamificationOutcome({
      questionId: "q1",
      rewardedQuestionIds: ["q1"],
      isCorrect: true,
      discordanceScore: 1,
      examMode: false,
    });
    expect(retry.shouldReward).toBe(false);
    expect(retry.nextRewardedIds).toEqual(["q1"]);

    // 3. QRM partial score 0.5 -> partial credit without breaking combo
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
    expect(qrmMid.nextRewardedIds).toEqual(["q1", "q2"]);

    // 4. QRM partial score 0.2 -> partial credit, resets perfection combo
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

    // 5. examMode active -> silent per-question, deferred to batch finishActiveSeries
    const examQ = evaluateQcmGamificationOutcome({
      questionId: "q4",
      rewardedQuestionIds: [],
      isCorrect: true,
      discordanceScore: 1,
      examMode: true,
    });
    expect(examQ.shouldReward).toBe(false);
  });
});

describe("Studio Gamification Open-Source Overhaul — Task 8 (3-Act Duel Arena & Solemn Exam Verdict)", () => {
  it("classifies exam mentions accurately (Major >= 16, Admis >= 12, À consolider < 12) and emits solemn Jury Verdict", () => {
    expect(resolveExamMention(16.0)).toBe("major");
    expect(resolveExamMention(15.9)).toBe("admis");
    expect(resolveExamMention(12.0)).toBe("admis");
    expect(resolveExamMention(11.9)).toBe("consolider");

    const received: DragonAnnouncementEvent[] = [];
    const unsub = subscribeDragonEvents((e) => received.push(e));

    emitExamJuryVerdict({ scorePercent: 85, level: 7, rankTitle: "Externe des Hôpitaux", xpDelta: 220 });
    emitExamJuryVerdict({ scorePercent: 65, level: 7, rankTitle: "Externe des Hôpitaux", xpDelta: 150 });
    emitExamJuryVerdict({ scorePercent: 45, level: 7, rankTitle: "Externe des Hôpitaux", xpDelta: 120 });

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

  it("emits 3-act Duel Arena verdicts and wires Duels, DuelGame, ExamenBlanc & Exams cleanly", () => {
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

    const duelsSrc = fs.readFileSync(path.join(ROOT, "src", "pages", "Duels.tsx"), "utf8");
    expect(duelsSrc).not.toContain("localStorage.setItem(\n          USER_GAMIFICATION_KEY");
    expect(duelsSrc).toContain("recordStudyAction");
    expect(duelsSrc).toContain("emitDuelArenaVerdict");
    expect(duelsSrc).toContain("DuelIntroClash");

    const duelGameSrc = fs.readFileSync(path.join(ROOT, "src", "pages", "DuelGame.tsx"), "utf8");
    expect(duelGameSrc).toContain("recordStudyAction");
    expect(duelGameSrc).toContain("emitDuelArenaVerdict");
    expect(duelGameSrc).toContain("DuelLiveMomentumHud");

    const ebSrc = fs.readFileSync(path.join(ROOT, "src", "pages", "ExamenBlanc.tsx"), "utf8");
    expect(ebSrc).toContain("setExamSilentMode");
    expect(ebSrc).toContain("emitExamJuryVerdict");

    const examsSrc = fs.readFileSync(path.join(ROOT, "src", "pages", "Exams.tsx"), "utf8");
    expect(examsSrc).toContain("setExamSilentMode");
    expect(examsSrc).toContain("emitExamJuryVerdict");
    expect(examsSrc).toContain("examen_blanc_complete");
  });
});
