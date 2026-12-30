import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, beforeEach, afterEach, vi } from "vitest";
import {
  createCooperativePauseGate,
  generationTracker,
} from "@/contexts/GenerationTrackerContext";
import {
  DRAGON_EVOLUTION_STAGES,
  getDragonStageForLevel,
} from "@/components/mascot/DawJangDragonMascot";
import {
  PRESTIGE_RANKS,
  DAILY_XP_CAP,
  DEFAULT_USER_STATS,
  buildAcademicBadges,
} from "@/hooks/useGamification";

const ROOT = path.resolve(__dirname, "..");

describe("Système v7 · Mascotte Dragon 3D, Sidebar ergonomique, Carte Académique & Panthéon", () => {
  beforeEach(() => {
    for (const job of generationTracker.getSnapshot()) {
      generationTracker.dismissJob(job.id);
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const job of generationTracker.getSnapshot()) {
      generationTracker.dismissJob(job.id);
    }
  });

  test("GenerationTracker suit le cycle start -> update monotone -> complete -> dismiss", () => {
    const id = generationTracker.startJob({
      id: "test-job-1",
      kind: "qcm",
      title: "Anémies hémolytiques",
      stepLabel: "Lot 1/2",
      pct: 12,
      readyCount: 0,
      targetCount: 10,
      targetRoute: "/qcm",
    });

    expect(generationTracker.getSnapshot()).toHaveLength(1);
    expect(generationTracker.getSnapshot()[0].status).toBe("running");

    // Progression monotone : ne régresse pas même si un appel signale une valeur inférieure
    generationTracker.updateJob(id, { pct: 5, stepLabel: "Lot 1/2" });
    expect(generationTracker.getSnapshot()[0].pct).toBe(12);

    generationTracker.updateJob(id, { pct: 64, readyCount: 6, stepLabel: "Lot 2/2" });
    expect(generationTracker.getSnapshot()[0].pct).toBe(64);
    expect(generationTracker.getSnapshot()[0].readyCount).toBe(6);

    generationTracker.completeJob(id, {
      stepLabel: "10 QCM prêts",
      targetState: { openSeriesId: "abc" },
    });
    const completed = generationTracker.getSnapshot()[0];
    expect(completed.status).toBe("completed");
    expect(completed.pct).toBe(100);
    expect(completed.targetState).toEqual({ openSeriesId: "abc" });

    generationTracker.dismissJob(id);
    expect(generationTracker.getSnapshot()).toHaveLength(0);
  });

  test("La mascotte Dragon DawJang couvre 5 stades atteignables (NV.1 / 3 / 7 / 12 / 18) avec 5 visuels 3D présents", () => {
    expect(DRAGON_EVOLUTION_STAGES).toHaveLength(5);
    expect(getDragonStageForLevel(1).stage).toBe(1);
    expect(getDragonStageForLevel(2).stage).toBe(1);
    expect(getDragonStageForLevel(3).stage).toBe(2);
    expect(getDragonStageForLevel(6).stage).toBe(2);
    expect(getDragonStageForLevel(7).stage).toBe(3);
    expect(getDragonStageForLevel(11).stage).toBe(3);
    expect(getDragonStageForLevel(12).stage).toBe(4);
    expect(getDragonStageForLevel(17).stage).toBe(4);
    expect(getDragonStageForLevel(18).stage).toBe(5);
    expect(getDragonStageForLevel(30).stage).toBe(5);
    expect(getDragonStageForLevel(30).nextLevel).toBeNull();

    for (const stage of DRAGON_EVOLUTION_STAGES) {
      const diskPath = path.join(ROOT, "public", stage.imageSrc.replace(/^\//, ""));
      expect(fs.existsSync(diskPath)).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(20_000);
    }
  });

  test("Gamification haute exigence : 30 grades académiques, 48 distinctions (8 piliers × 6 raretés dont Céleste)", () => {
    expect(PRESTIGE_RANKS).toHaveLength(30);
    expect(PRESTIGE_RANKS[29].level).toBe(30);
    expect(PRESTIGE_RANKS[29].maxXp).toBe(500000);
    expect(DAILY_XP_CAP).toBe(850);

    const badges = buildAcademicBadges(DEFAULT_USER_STATS.metrics, 0);
    expect(badges).toHaveLength(48);
    expect(badges.filter((b) => b.rarity === "celeste")).toHaveLength(8);
  });

  test("AppSidebar : largeur ergonomique 13.5rem, Studio Académique, tiroir Fiches (Flashcards + Smart) et banderole vers le haut", () => {
    const sidebarSrc = fs.readFileSync(
      path.join(ROOT, "src/components/AppSidebar.tsx"),
      "utf8"
    );
    expect(sidebarSrc).not.toContain("GlobalSearch");
    expect(sidebarSrc).not.toContain("/infini");
    expect(sidebarSrc).not.toContain("Mode Infini");
    expect(sidebarSrc).toContain('"--sidebar-width": "13.5rem"');
    expect(sidebarSrc).toContain("Studio Académique");
    expect(sidebarSrc).toContain('title: "Flashcards"');
    expect(sidebarSrc).toContain('url: "/flashcards"');
    expect(sidebarSrc).toContain('title: "Smart Flashcards"');
    expect(sidebarSrc).toContain('url: "/smart-flashcards"');
    expect(sidebarSrc).toContain("utilityRibbonOpen");
    expect(sidebarSrc).toContain("absolute bottom-full");
    expect(sidebarSrc).toContain("dawjangSidebarActivePill");
    expect(sidebarSrc).toContain("DawJangDragonMascot");
    expect(sidebarSrc).toContain("group/expand");
  });

  test("Carte Académique, Panthéon & Dashboard : zéro /100 en dur, filigrane Dragon et export PNG", () => {
    const heroStageSrc = fs.readFileSync(
      path.join(ROOT, "src/components/dashboard/MomentumCompanionCard.tsx"),
      "utf8"
    );
    const dashboardSrc = fs.readFileSync(
      path.join(ROOT, "src/pages/Dashboard.tsx"),
      "utf8"
    );
    const badgeDisplaySrc = fs.readFileSync(
      path.join(ROOT, "src/components/gamification/BadgeDisplay.tsx"),
      "utf8"
    );
    const sovereignCardSrc = fs.readFileSync(
      path.join(ROOT, "src/gamification/ui/pantheon/SovereignMemberCard.tsx"),
      "utf8"
    );
    const dragonStudioSrc = fs.readFileSync(
      path.join(ROOT, "src/gamification/ui/pantheon/DragonStudioTab.tsx"),
      "utf8"
    );
    const constructeurSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8"
    );
    const layoutSrc = fs.readFileSync(
      path.join(ROOT, "src/components/Layout.tsx"),
      "utf8"
    );

    expect(dashboardSrc).not.toContain("/infini");
    expect(heroStageSrc).not.toContain("/100");
    expect(heroStageSrc).toContain("DawJangDragonMascot");
    expect(badgeDisplaySrc).toContain("SovereignMemberCard");
    expect(badgeDisplaySrc).toContain("DawJangDragonIcon");
    expect(sovereignCardSrc).toContain("html2canvas");
    expect(dragonStudioSrc).toContain("DRAGON_EVOLUTION_STAGES");
    expect(constructeurSrc).not.toContain('role="progressbar"');
    expect(layoutSrc).toContain("<LiveGenerationOrb />");
    expect(layoutSrc).toContain("<GamificationRootStage />");
  });

  test("Cadran chronographe : pause coopérative, reprise, retry, abort-en-pause et asymptote anti-gel (plafond 92 %)", async () => {
    vi.useFakeTimers();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const onRetry = vi.fn();

    const id = generationTracker.startJob({
      id: "dial-test-1",
      kind: "smart_flashcards",
      title: "Thrombopénies",
      stepLabel: "Génération de 12 cartes…",
      pct: 22,
      targetRoute: "/smart-flashcards",
      onPause,
      onResume,
      onRetry,
    });

    // Asymptote anti-gel : progresse doucement pendant l'attente sans dépasser 92 %
    vi.advanceTimersByTime(5_000);
    const afterCreep = generationTracker.getSnapshot()[0].pct;
    expect(afterCreep).toBeGreaterThan(22);
    expect(afterCreep).toBeLessThanOrEqual(92);

    // Pause fige la progression et déclenche onPause
    generationTracker.pauseJob(id);
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(generationTracker.getSnapshot()[0].status).toBe("paused");
    const pausedPct = generationTracker.getSnapshot()[0].pct;
    vi.advanceTimersByTime(8_000);
    expect(generationTracker.getSnapshot()[0].pct).toBe(pausedPct);

    // Reprise relance le suivi
    generationTracker.resumeJob(id);
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(generationTracker.getSnapshot()[0].status).toBe("running");

    // Échec puis Réessayer
    generationTracker.failJob(id, "Timeout réseau");
    expect(generationTracker.getSnapshot()[0].status).toBe("error");
    generationTracker.retryJob(id);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(generationTracker.getSnapshot()).toHaveLength(0);

    // Porte de pause coopérative débloquée proprement sur resume et sur abort
    const ctrl = new AbortController();
    const gate = createCooperativePauseGate(ctrl.signal);
    gate.pause();
    let passed = false;
    const waitPromise = gate.waitIfPaused().then(() => {
      passed = true;
    });
    await Promise.resolve();
    expect(passed).toBe(false);
    gate.resume();
    await waitPromise;
    expect(passed).toBe(true);

    // Déblocage sur abort pendant une pause
    const abortCtrl = new AbortController();
    const abortGate = createCooperativePauseGate(abortCtrl.signal);
    abortGate.pause();
    let unblocked = false;
    const abortWait = abortGate.waitIfPaused().then(() => {
      unblocked = true;
    });
    await Promise.resolve();
    expect(unblocked).toBe(false);
    abortCtrl.abort();
    await abortWait;
    expect(unblocked).toBe(true);
  });

  test("Contrats Anti-AI-Slop & 5 instruments circulaires dédiés (orbe 60px, micro-dock 268px, clic extérieur, zéro mascotte/Jiaolong)", () => {
    const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

    expect(
      fs.existsSync(path.join(ROOT, "src/components/generation/JiaolongOuroborosGauge.tsx"))
    ).toBe(false);
    expect(
      fs.existsSync(path.join(ROOT, "src/lib/audio/jiaolongSoundEngine.ts"))
    ).toBe(false);
    expect(
      fs.existsSync(path.join(ROOT, "src/components/generation/PrecisionDialGauge.tsx"))
    ).toBe(false);

    const orbSrc = read("src/components/generation/LiveGenerationOrb.tsx");
    const gaugeSrc = read("src/components/generation/gauges/DomainCircularGauge.tsx");
    const presetsSrc = read("src/components/generation/orbPresets.ts");
    const soundSrc = read("src/lib/audio/generationSoundEngine.ts");
    const ctxSrc = read("src/contexts/GenerationTrackerContext.tsx");

    for (const [name, src] of [
      ["LiveGenerationOrb.tsx", orbSrc],
      ["DomainCircularGauge.tsx", gaugeSrc],
      ["orbPresets.ts", presetsSrc],
    ] as const) {
      expect(src, `${name} sans font-serif`).not.toMatch(/\bfont-serif\b/);
      expect(src, `${name} sans transition-all`).not.toMatch(/\btransition-all\b/);
      expect(src, `${name} sans shadow-xs`).not.toMatch(/\bshadow-2?xs\b/);
      expect(src, `${name} sans duration-250 (invalide Tailwind v3)`).not.toMatch(
        /\bduration-250\b/
      );
    }

    expect(orbSrc).toContain('AnimatePresence mode="wait"');
    expect(orbSrc).toContain("DomainCircularGauge");
    expect(orbSrc).toContain("ORB_ENGINE_PRESETS");
    expect(orbSrc).toContain("inferKindForPath");
    expect(orbSrc).toContain("h-[60px] w-[60px]");
    expect(orbSrc).toContain("w-[min(calc(100vw-1.75rem),296px)]");
    expect(orbSrc).toContain('document.addEventListener("pointerdown", onPointerDown, true)');
    expect(orbSrc).toContain("Confirmer ?");
    expect(orbSrc).not.toContain("hover:bg-destructive/12");
    expect(orbSrc).not.toContain('role="dialog"');
    expect(orbSrc).not.toContain("DawJangDragonMascot");
    expect(orbSrc).not.toContain("Jiaolong");

    expect(gaugeSrc).toContain("QcmApertureSvg");
    expect(gaugeSrc).toContain("SummaryCompassSvg");
    expect(gaugeSrc).toContain("ExamChronoSvg");
    expect(gaugeSrc).toContain("FlashcardFanSvg");
    expect(gaugeSrc).toContain("SmartSynapseSvg");
    expect(gaugeSrc).toContain("RollingPercent");

    expect(presetsSrc).toContain("Ouvrir la série");
    expect(presetsSrc).toContain("Lire la synthèse");
    expect(presetsSrc).toContain("Entrer en salle");
    expect(presetsSrc).toContain("Valider les fiches");
    expect(presetsSrc).toContain("Lancer la session");

    expect(soundSrc).toContain("COMPLETE_CHORDS");
    expect(soundSrc).toContain("generationSound");

    expect(ctxSrc).toContain("generationSound");
    expect(ctxSrc).toContain("ORB_ENGINE_PRESETS");
    expect(ctxSrc).not.toContain("jiaolongSound");
    expect(ctxSrc).toContain("createCooperativePauseGate");
    expect(ctxSrc).not.toContain("link[rel='icon']");

    const smartSrc = read("src/hooks/useSmartSession.ts");
    expect(smartSrc).toContain("if (controller.signal.aborted)");

    const qcmSrc = read("src/hooks/useQcmGeneration.ts");
    expect(qcmSrc).toContain("createCooperativePauseGate");
    expect(qcmSrc).toContain("generationTracker.updateJob(appendJobId");

    const ebSrc = read("src/pages/ExamenBlanc.tsx");
    expect(ebSrc).toContain("notifyIfHidden: false");

    const sumSrc = read("src/pages/GenerateSummary.tsx");
    expect(sumSrc).toContain("createCooperativePauseGate");

    const fcSrc = read("src/components/flashcards/FlashcardStudio.tsx");
    expect(fcSrc).toContain("mutController.abort()");
  });
});
