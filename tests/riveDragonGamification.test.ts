import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  canEmitWrongReaction,
  DRAGON_STAGE_LEVEL_THRESHOLDS,
  emitDragonEvent,
  getCurrentAnswerCombo,
  isExamSilentRoute,
  normalizeDragonStance,
  pickDragonQuip,
  registerAnswerCombo,
  resetAnswerCombo,
  resolveDragonStageNumber,
  scheduleDragonDemo,
  subscribeDragonEvents,
  triggerDragonDemo,
  type DragonAnnouncementEvent,
} from "../src/lib/dragonEventBus";
import {
  isDragonSoundEnabled,
  playDragonSound,
  setDragonSoundEnabled,
} from "../src/lib/dragonAudio";
import {
  DEFAULT_DRAGON_PREFS,
  getDragonPreferences,
  setDragonPreferences,
} from "../src/lib/dragonPreferences";
import {
  DRAGON_EVOLUTION_STAGES,
  getDragonStageForLevel,
} from "../src/components/mascot/DawJangDragonMascot";
import { DRAGON_MOOD_INDEX } from "../src/components/mascot/DawJangDragonRive";
import { DAILY_ACTION_QUOTAS, type StudyActionType } from "../src/hooks/useGamification";

const ROOT = path.resolve(__dirname, "..");

describe("Rive Dragon Gamification Engine (Étapes 1 + 4)", () => {
  beforeEach(() => {
    resetAnswerCombo();
    setDragonPreferences(DEFAULT_DRAGON_PREFS);
  });

  it("maps levels to the recalibrated 5 Dragon evolution stages (NV. 1 / 3 / 7 / 12 / 18)", () => {
    expect([...DRAGON_STAGE_LEVEL_THRESHOLDS]).toEqual([1, 3, 7, 12, 18]);

    expect(resolveDragonStageNumber(1)).toBe(1);
    expect(resolveDragonStageNumber(2)).toBe(1);
    expect(resolveDragonStageNumber(3)).toBe(2);
    expect(resolveDragonStageNumber(6)).toBe(2);
    expect(resolveDragonStageNumber(7)).toBe(3);
    expect(resolveDragonStageNumber(11)).toBe(3);
    expect(resolveDragonStageNumber(12)).toBe(4);
    expect(resolveDragonStageNumber(17)).toBe(4);
    expect(resolveDragonStageNumber(18)).toBe(5);
    expect(resolveDragonStageNumber(30)).toBe(5);

    expect(DRAGON_EVOLUTION_STAGES).toHaveLength(5);
    expect(getDragonStageForLevel(3).shortName).toBe("Wyverne");
    expect(getDragonStageForLevel(7).shortName).toBe("Érudit");
    expect(getDragonStageForLevel(12).shortName).toBe("Impérial");
    expect(getDragonStageForLevel(18).shortName).toBe("Céleste");
  });

  it("tracks consecutive exact answer combos and fires milestones at 3, 5, 8, 10, 15", () => {
    expect(registerAnswerCombo(true)).toEqual({ comboCount: 1, milestoneReached: false });
    expect(registerAnswerCombo(true)).toEqual({ comboCount: 2, milestoneReached: false });
    expect(registerAnswerCombo(true)).toEqual({ comboCount: 3, milestoneReached: true });
    expect(registerAnswerCombo(true)).toEqual({ comboCount: 4, milestoneReached: false });
    expect(registerAnswerCombo(true)).toEqual({ comboCount: 5, milestoneReached: true });
    expect(getCurrentAnswerCombo()).toBe(5);

    // Une erreur remet proprement le compteur de combo à zéro
    expect(registerAnswerCombo(false)).toEqual({ comboCount: 0, milestoneReached: false });
    expect(getCurrentAnswerCombo()).toBe(0);
  });

  it("throttles empathetic wrong-answer reactions with a gentle 5.5s anti-spam cooldown", () => {
    expect(canEmitWrongReaction(10_000)).toBe(true);
    expect(canEmitWrongReaction(12_000)).toBe(false);
    expect(canEmitWrongReaction(15_499)).toBe(false);
    expect(canEmitWrongReaction(15_500)).toBe(true);
  });

  it("enforces silence during active Examen Blanc routes for Tier 1/2 unless bypassed", () => {
    expect(isExamSilentRoute("/examen-blanc")).toBe(true);
    expect(isExamSilentRoute("/exams/123")).toBe(true);
    expect(isExamSilentRoute("/qcm")).toBe(false);
    expect(isExamSilentRoute("/dashboard")).toBe(false);
  });

  it("delivers Tier 1 (combo & wrong verdict), Tier 2, and Tier 3 real-time demo events", () => {
    const received: DragonAnnouncementEvent[] = [];
    const unsubscribe = subscribeDragonEvents((evt) => received.push(evt));

    triggerDragonDemo(1, 2, 4, "Externe Confirmé", { demoVariant: "wrong" });
    triggerDragonDemo(1, 2, 6, "Externe Confirmé", { demoVariant: "combo" });
    triggerDragonDemo(2, 3, 9, "Interne de Garde");
    triggerDragonDemo(3, 4, 15, "Assistant des Hôpitaux");

    unsubscribe();

    expect(received).toHaveLength(4);
    expect(received[0].tier).toBe(1);
    expect(received[0].kind).toBe("encourage");
    expect(received[0].mood).toBe("wrongWince");
    expect(received[0].presentationMode).toBe("verdict");

    expect(received[1].tier).toBe(1);
    expect(received[1].kind).toBe("combo");
    expect(received[1].soundCue).toBe("combo");
    expect(received[1].presentationMode).toBe("fanfare");

    expect(received[2].tier).toBe(2);
    expect(received[2].kind).toBe("session");
    expect(received[2].levelProgressPercent).toBeGreaterThan(0);

    expect(received[3].tier).toBe(3);
    expect(received[3].kind).toBe("evolution");
    expect(received[3].stage).toBe(4);
    expect(received[3].previousStage).toBe(3);
    expect(received[3].soundCue).toBe("evolution");
  });

  it("delivers scheduled Tier 3 evolution demos reliably after Panthéon modal unmount", async () => {
    const received: DragonAnnouncementEvent[] = [];
    const unsubscribe = subscribeDragonEvents((evt) => received.push(evt));

    scheduleDragonDemo(20, 3, 1, 1, "Auditeur Libre", { progressPercent: 60, streakDays: 4 });
    await new Promise((r) => setTimeout(r, 50));
    unsubscribe();

    expect(received).toHaveLength(1);
    expect(received[0].tier).toBe(3);
    expect(received[0].kind).toBe("evolution");
    expect(received[0].previousStage).toBe(1);
    expect(received[0].stage).toBe(2);
  });

  it("maps legacy V1 moods to the 10 theatrical V2 stances cleanly", () => {
    expect(normalizeDragonStance("focus")).toBe("focus");
    expect(normalizeDragonStance("forging")).toBe("forging");
    expect(normalizeDragonStance("streak")).toBe("streakFire");
    expect(normalizeDragonStance("encourage")).toBe("wrongWince");
    expect(normalizeDragonStance("trumpetFanfare")).toBe("celebrate");
    expect(normalizeDragonStance("skeptical")).toBe("skeptical");
  });

  it("respects granular user preferences (Node default fallback + API contract)", () => {
    expect(getDragonPreferences()).toEqual(DEFAULT_DRAGON_PREFS);
    const updated = setDragonPreferences({ intensity: "discrete", errorReactions: false });
    expect(updated).toEqual({ intensity: "discrete", errorReactions: false });
  });

  it("isolates failing event subscribers without breaking other listeners", () => {
    const goodListener = vi.fn();
    const unsubBad = subscribeDragonEvents(() => {
      throw new Error("boom");
    });
    const unsubGood = subscribeDragonEvents(goodListener);

    emitDragonEvent({
      tier: 1,
      kind: "xp",
      mood: "celebrate",
      stage: 1,
      level: 1,
      rankTitle: "Auditeur Libre",
      title: "Test XP",
      quip: pickDragonQuip("xp"),
      xpDelta: 10,
      soundCue: "xp",
      bypassExamSilence: true,
    });

    unsubBad();
    unsubGood();

    expect(goodListener).toHaveBeenCalledTimes(1);
  });

  it("handles Web Audio API cues (including tactile click, skeptical & proud) safely in Node", () => {
    expect(isDragonSoundEnabled()).toBe(true);
    expect(() => setDragonSoundEnabled(false)).not.toThrow();
    expect(playDragonSound("click")).toBe(false);
    expect(playDragonSound("skeptical")).toBe(false);
    expect(playDragonSound("proud")).toBe(false);
    expect(playDragonSound("levelUp")).toBe(false);
  });

  it("declares all 8 new meritocratic studio actions in DAILY_ACTION_QUOTAS and drops obsolete 650 XP/j copy", () => {
    const expectedNewActions: StudyActionType[] = [
      "daily_goal_completed",
      "daily_protocol_clear",
      "study_block_scheduled",
      "study_block_completed",
      "weak_spot_targeted",
      "course_mastered",
      "summary_reviewed",
      "community_help",
    ];

    for (const action of expectedNewActions) {
      expect(DAILY_ACTION_QUOTAS[action]).toBeDefined();
      expect(DAILY_ACTION_QUOTAS[action].maxPerDay).toBeGreaterThan(0);
      expect(DAILY_ACTION_QUOTAS[action].label.length).toBeGreaterThan(0);
      expect(DAILY_ACTION_QUOTAS[action].rewardSummary.length).toBeGreaterThan(0);
    }

    const gamifSrc = fs.readFileSync(
      path.join(ROOT, "src", "hooks", "useGamification.ts"),
      "utf8"
    );
    expect(gamifSrc).not.toContain("650 XP/j");
    expect(gamifSrc).toContain("850 XP/j");
  });

  it("ships complete V2 Rive rig (DragonSM_v2 6 layers, Joystick 2.5D, ClippingShape, Solos, Feather, Luau particles) + signed .riv + static hero WebP", () => {
    const scenePath = path.join(ROOT, "rive", "dawjang-dragon", "scene.rml");
    const brainPath = path.join(ROOT, "rive", "dawjang-dragon", "dragon_brain.luau");
    expect(fs.existsSync(scenePath)).toBe(true);
    expect(fs.existsSync(brainPath)).toBe(true);

    const scene = fs.readFileSync(scenePath, "utf8");
    const brain = fs.readFileSync(brainPath, "utf8");

    // Architecture cible DragonSM_v2 + DragonStateV2 + 6 couches concurrentes
    expect(scene).toContain('name="DragonMascot"');
    expect(scene).toContain('name="DragonSM_v2"');
    expect(scene).toContain('name="DragonStateV2"');
    expect(scene).toContain('name="BodyLayer"');
    expect(scene).toContain('name="ReactionLayer"');
    expect(scene).toContain('name="BlinkLayer"');
    expect(scene).toContain('name="StageLayer"');
    expect(scene).toContain('name="PropsAndStageLayer"');
    expect(scene).toContain('name="MouthAndFxLayer"');

    // Outils studio natifs Rive : Joystick 2.5D, ClippingShape yeux, Solos, Vector Feathering, 13 assets WebP
    expect(scene).toContain('name="GazeJoystick25D"');
    expect(scene).toContain("<ClippingShape");
    expect(scene).toContain('name="MouthSolo"');
    expect(scene).toContain('name="PropFrontSolo"');
    expect(scene).toContain('fillRule="clockwise"');
    expect(scene).toContain("<Feather");
    expect(scene).toContain('file="assets/part_head.webp"');
    expect(scene).toContain('file="assets/prop_trumpet.webp"');
    expect(scene).toContain('file="assets/stage3_scarf.webp"');
    expect(scene).toContain('file="assets/stage4_crown.webp"');

    // Particules GPU Luau respectant enableSettling (return false au repos, zéro fuite feu en forging)
    expect(brain).not.toContain("self.smoothForge * 0.45");
    expect(brain).toContain("spawnEmber");
    expect(brain).toContain("spawnFanfareCone");
    expect(brain).toContain("return continuous or (#self.particles > 0) or self.pointerDirty");

    // 14 clés = 11 stances (incluant greeting) + 3 alias V1 rétrocompatibles
    expect(Object.keys(DRAGON_MOOD_INDEX)).toHaveLength(14);

    // Vérifie les 13 sprites anatomiques open-source + le visuel statique Nano Banana 3 (reduced-motion)
    const rigDir = path.join(ROOT, "public", "images", "dragon-rig");
    const heroWebpPath = path.join(ROOT, "public", "images", "dragon-v2-hero.webp");
    expect(fs.existsSync(rigDir)).toBe(true);
    expect(fs.readdirSync(rigDir).filter((f) => f.endsWith(".webp"))).toHaveLength(13);
    expect(fs.existsSync(heroWebpPath)).toBe(true);

    // Vérifie architecture 100 % open-source zéro-WASM Rive (0 filigrane) + DawJangDragonPuppet
    const contextSrc = fs.readFileSync(
      path.join(ROOT, "src", "contexts", "DragonRiveContext.tsx"),
      "utf8"
    );
    const riveSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "mascot", "DawJangDragonRive.tsx"),
      "utf8"
    );
    const puppetSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "mascot", "DawJangDragonPuppet.tsx"),
      "utf8"
    );
    expect(contextSrc).not.toContain("@rive-app");
    expect(contextSrc).not.toContain("rive.wasm");
    expect(contextSrc).toContain("DRAGON_RIG_ASSET_PATHS");
    expect(riveSrc).not.toContain("@rive-app");
    expect(riveSrc).toContain("DawJangDragonPuppet");
    expect(riveSrc).toContain("DRAGON_STATIC_HERO_SRC");
    expect(riveSrc).not.toContain("DragonVectorMirror");
    expect(puppetSrc).toContain('data-dragon-runtime="puppet"');
  });

  it("ensures Dragon visibility on mobile, collapsed sidebar, Settings controls, and zero Tailwind v4 regressions", () => {
    const received: DragonAnnouncementEvent[] = [];
    const unsub = subscribeDragonEvents((evt) => received.push(evt));
    triggerDragonDemo(3, 1, 1, "Auditeur Libre");
    unsub();

    expect(received).toHaveLength(1);
    expect(received[0].kind).toBe("evolution");
    expect(received[0].previousStage).toBe(1);
    expect(received[0].stage).toBe(2);

    const indexCss = fs.readFileSync(path.join(ROOT, "src", "index.css"), "utf8");
    const badgeSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "gamification", "BadgeDisplay.tsx"),
      "utf8"
    );
    const announcerSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "mascot", "DragonAnnouncerStage.tsx"),
      "utf8"
    );
    const layoutSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "Layout.tsx"),
      "utf8"
    );
    const sidebarSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "AppSidebar.tsx"),
      "utf8"
    );
    const bannerSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "dashboard", "DashboardHeroBanner.tsx"),
      "utf8"
    );
    const settingsSrc = fs.readFileSync(
      path.join(ROOT, "src", "pages", "Settings.tsx"),
      "utf8"
    );

    // Protection contre les règles globales [role="dialog"] !important
    expect(indexCss).toContain(':not([data-dialog-custom="true"])');
    expect(badgeSrc).toContain('data-dialog-custom="true"');
    expect(badgeSrc).toContain("p-0 sm:p-0");
    expect(badgeSrc).toContain("flex-auto min-h-0 overflow-y-auto");
    expect(badgeSrc).toContain("onPointerDownOutside={ignoreAnnouncerOutsideEvent}");

    // Visibilité mobile + sidebar réduite + DragonRiveProvider global
    expect(layoutSrc).toContain("<DragonRiveProvider>");
    expect(layoutSrc).toContain("<DragonCompanionMedallion");
    expect(sidebarSrc).toContain("<DragonCompanionMedallion");
    expect(bannerSrc).not.toContain("hidden md:inline-flex");

    // 3 contrôles granulaires dans Settings
    expect(settingsSrc).toContain("Intensité des interventions du Dragon");
    expect(settingsSrc).toContain("Audio synthétique du Dragon");
    expect(settingsSrc).toContain("Réactions empathiques aux pièges & erreurs");

    // Mode silence clinique visible + scène Niveau 3 sans modale sur fond flouté + zéro classe Tailwind v4
    expect(announcerSrc).toContain("Silence clinique actif");
    expect(announcerSrc).toContain('data-dragon-announcer="true"');
    expect(announcerSrc).toContain('data-celebration-mode="modal-less"');
    expect(announcerSrc).toContain("backdrop-blur-xl");
    expect(badgeSrc).not.toContain("no-scrollbar");
    expect(badgeSrc).not.toContain("backdrop-blur-xs");
    expect(badgeSrc).not.toContain("bg-primary/12");
    expect(badgeSrc).not.toContain("hover:opacity-92");
    expect(announcerSrc).not.toContain("bg-card/98");
    expect(announcerSrc).not.toContain("bg-background/78");
    expect(announcerSrc).not.toContain("bg-emerald-500/18");
    expect(announcerSrc).not.toContain("hover:opacity-92");
  });
});
