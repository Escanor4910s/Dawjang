import fs from "node:fs";
import path from "node:path";
import { describe, expect, test, beforeEach } from "vitest";
import { generationTracker } from "@/contexts/GenerationTrackerContext";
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
    const bannerSrc = fs.readFileSync(
      path.join(ROOT, "src/components/dashboard/DashboardHeroBanner.tsx"),
      "utf8"
    );
    const badgeDisplaySrc = fs.readFileSync(
      path.join(ROOT, "src/components/gamification/BadgeDisplay.tsx"),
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

    expect(bannerSrc).not.toContain("/infini");
    expect(bannerSrc).not.toContain("/100");
    expect(bannerSrc).toContain("DawJangDragonMascot");
    expect(badgeDisplaySrc).toContain("SovereignMemberCard");
    expect(badgeDisplaySrc).toContain("DawJangDragonIcon");
    expect(badgeDisplaySrc).toContain("html2canvas");
    expect(badgeDisplaySrc).toContain("DRAGON_EVOLUTION_STAGES");
    expect(constructeurSrc).not.toContain('role="progressbar"');
    expect(layoutSrc).toContain("<LiveGenerationOrb />");
  });
});
