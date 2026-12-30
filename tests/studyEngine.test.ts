// tests/studyEngine.test.ts
import { describe, expect, it } from "vitest";
import {
  DAILY_ACTION_QUOTAS,
  DAILY_XP_CAP,
  DEFAULT_USER_STATS,
  PRESTIGE_RANKS,
  normalizeUserStats,
  resolveRankForXp,
} from "../src/gamification/domain/catalog";
import {
  buildReal28DayMatrix,
  compute28DayActivePercent,
  evaluateStudyAction,
  type ExtendedUserStats,
} from "../src/gamification/domain/studyEngine";
import {
  DRAGON_STAGE_THRESHOLDS,
  resolveDragonAscension,
  resolveDragonStage,
} from "../src/gamification/tokens";

function makeStats(patch?: Partial<ExtendedUserStats>): ExtendedUserStats {
  const base = normalizeUserStats(DEFAULT_USER_STATS) as ExtendedUserStats;
  return {
    ...base,
    ...patch,
    metrics: {
      ...base.metrics,
      ...(patch?.metrics || {}),
    },
    dailyBudget: patch?.dailyBudget ?? {
      dateKey: "2026-12-21",
      xpEarnedToday: 0,
      counts: {},
    },
  };
}

const FIXED_CTX = {
  nowMs: new Date("2026-12-21T10:00:00Z").getTime(),
  todayKey: "2026-12-21",
  yesterdayKey: "2026-12-20",
  formattedDate: "21 déc. 2026",
};

describe("studyEngine — Progression, Combos Scopés & Quotas (100 % pur)", () => {
  it("calcule les 5 stades (1/3/7/12/18) et l'Ascension infinie (+1 rang tous les 6 niveaux)", () => {
    expect([...DRAGON_STAGE_THRESHOLDS]).toEqual([1, 3, 7, 12, 18]);
    expect(resolveDragonStage(1)).toBe(1);
    expect(resolveDragonStage(3)).toBe(2);
    expect(resolveDragonStage(7)).toBe(3);
    expect(resolveDragonStage(12)).toBe(4);
    expect(resolveDragonStage(18)).toBe(5);
    expect(resolveDragonStage(42)).toBe(5);

    expect(resolveDragonAscension(17)).toBe(0);
    expect(resolveDragonAscension(18)).toBe(1);
    expect(resolveDragonAscension(23)).toBe(1);
    expect(resolveDragonAscension(24)).toBe(2);
    expect(resolveDragonAscension(30)).toBe(3);
  });

  it("isole strictement les combos QCM et Flashcards (plus de fuite globale entre activités)", () => {
    let state = makeStats();

    // 2 bonnes flashcards -> combo flashcards = 2 (pas encore de palier ×3)
    state = evaluateStudyAction(
      state,
      { type: "flashcard_review", rating: "good" },
      FIXED_CTX
    ).nextStats;
    state = evaluateStudyAction(
      state,
      { type: "flashcard_review", rating: "easy" },
      FIXED_CTX
    ).nextStats;
    expect(state.comboByScope?.flashcards).toBe(2);

    // 1 bon QCM -> NE DOIT PAS déclencher Combo ×3 !
    const qcm1 = evaluateStudyAction(
      state,
      { type: "qcm_answer", correct: true },
      FIXED_CTX
    );
    expect(qcm1.nextStats.comboByScope?.qcm).toBe(1);
    expect(qcm1.nextStats.comboByScope?.flashcards).toBe(2);
    expect(qcm1.events.some((e) => e.type === "combo")).toBe(false);

    // 2 autres bons QCM -> déclenche Combo ×3 sur le scope QCM uniquement
    state = evaluateStudyAction(
      qcm1.nextStats,
      { type: "qcm_answer", correct: true },
      FIXED_CTX
    ).nextStats;
    const qcm3 = evaluateStudyAction(
      state,
      { type: "qcm_answer", correct: true },
      FIXED_CTX
    );
    expect(qcm3.nextStats.comboByScope?.qcm).toBe(3);
    expect(qcm3.events).toContainEqual(
      expect.objectContaining({ type: "combo", scope: "qcm", comboCount: 3 })
    );

    // Une erreur QCM réinitialise le combo QCM sans toucher au combo Flashcards
    const qcmWrong = evaluateStudyAction(
      qcm3.nextStats,
      { type: "qcm_answer", correct: false },
      FIXED_CTX
    );
    expect(qcmWrong.nextStats.comboByScope?.qcm).toBe(0);
    expect(qcmWrong.nextStats.comboByScope?.flashcards).toBe(2);
  });

  it("applique strictement le plafond journalier (850 XP/j) et les quotas par action", () => {
    const nearCap = makeStats({
      // Badge synthese-tier-1 (2 résumés) déjà acquis afin d'isoler strictement le test du plafond journalier
      unlockedBadgeIds: ["synthese-tier-1"],
      dailyBudget: {
        dateKey: "2026-12-21",
        xpEarnedToday: DAILY_XP_CAP - 10,
        counts: {},
      },
    });

    // Une synthèse vaut 25 XP, mais il ne reste que 10 XP de budget aujourd'hui
    const res1 = evaluateStudyAction(
      nearCap,
      { type: "summary_created" },
      FIXED_CTX
    );
    expect(res1.xpAwarded).toBe(10);
    expect(res1.capped).toBe(false);
    expect(res1.nextStats.dailyBudget.xpEarnedToday).toBe(DAILY_XP_CAP);

    // Action suivante le même jour -> 0 XP mais les vrais compteurs d'effort continuent de monter
    const res2 = evaluateStudyAction(
      res1.nextStats,
      { type: "summary_created" },
      FIXED_CTX
    );
    expect(res2.xpAwarded).toBe(0);
    expect(res2.capped).toBe(true);
    expect(res2.nextStats.metrics.summariesCreated).toBe(2);

    // Vérifie le quota par activité (ex: summary_created maxPerDay = 3)
    const quotaMaxed = makeStats({
      dailyBudget: {
        dateKey: "2026-12-21",
        xpEarnedToday: 75,
        counts: { summary_created: DAILY_ACTION_QUOTAS.summary_created.maxPerDay },
      },
    });
    const resQuota = evaluateStudyAction(
      quotaMaxed,
      { type: "summary_created" },
      FIXED_CTX
    );
    expect(resQuota.xpAwarded).toBe(0);
    expect(resQuota.capped).toBe(true);
  });

  it("honore xpOverride pour grantDawJangXP(amount) tout en respectant le plafond journalier", () => {
    const start = makeStats();
    const res = evaluateStudyAction(
      start,
      { type: "qcm_answer", correct: true, label: "Bonus spécial" },
      { ...FIXED_CTX, xpOverride: 120 }
    );
    expect(res.xpAwarded).toBe(120);
    expect(res.nextStats.xp).toBe(120);
  });

  it("enchaîne level_up + badge_unlocked sans doublon duel_victory quand deferVerdictToPage est actif", () => {
    // 290 XP (10 XP sous LV.2 = 300 XP) + 1 duel déjà gagné -> 2e victoire = Level-Up + Badge Premier Gant I
    const seeded = makeStats({
      xp: 290,
      totalXp: 290,
      metrics: {
        ...DEFAULT_USER_STATS.metrics,
        duelsWon: 1,
        duelsPlayed: 1,
      },
    });
    const res = evaluateStudyAction(
      seeded,
      { type: "duel_complete", won: true, deferVerdictToPage: true },
      FIXED_CTX
    );
    expect(res.leveledUp).toBe(true);
    expect(res.nextStats.level).toBe(2);
    expect(res.newlyUnlocked.some((b) => b.id === "duels-tier-1")).toBe(true);
    expect(res.events.some((e) => e.type === "duel_victory")).toBe(false);
    expect(res.events.some((e) => e.type === "level_up")).toBe(true);
    expect(res.events.some((e) => e.type === "badge_unlocked")).toBe(true);
    expect(
      res.events.some((e) => e.type === "xp_orb" && e.tone === "gold")
    ).toBe(true);
  });

  it("émet evolution (et non level_up) lors d'un changement de stade visuel (LV.2 -> LV.3)", () => {
    // LV.3 démarre à 800 XP
    const nearEvo = makeStats({ xp: 780, totalXp: 780 });
    const res = evaluateStudyAction(
      nearEvo,
      { type: "summary_created" },
      FIXED_CTX
    );
    expect(res.evolved).toBe(true);
    expect(res.nextStats.level).toBe(3);
    expect(res.events).toContainEqual(
      expect.objectContaining({
        type: "evolution",
        previousStage: 1,
        stage: 2,
        level: 3,
      })
    );
    expect(res.events.some((e) => e.type === "level_up")).toBe(false);
  });

  it("maintient une série sur jours consécutifs, repart à 1 après rupture, et calcule la vraie matrice 28 jours", () => {
    const day1 = evaluateStudyAction(
      makeStats(),
      { type: "qcm_answer", correct: true },
      {
        todayKey: "2026-12-19",
        yesterdayKey: "2026-12-18",
        formattedDate: "19 déc. 2026",
      }
    ).nextStats;
    expect(day1.streak).toBe(1);

    const day2 = evaluateStudyAction(
      day1,
      { type: "qcm_answer", correct: true },
      {
        todayKey: "2026-12-20",
        yesterdayKey: "2026-12-19",
        formattedDate: "20 déc. 2026",
      }
    ).nextStats;
    expect(day2.streak).toBe(2);

    // Saut d'une journée (pas d'étude le 21, reprise le 22) -> série repart à 1, longestStreak reste 2
    const day4 = evaluateStudyAction(
      day2,
      { type: "qcm_answer", correct: true },
      {
        todayKey: "2026-12-22",
        yesterdayKey: "2026-12-21",
        formattedDate: "22 déc. 2026",
      }
    ).nextStats;
    expect(day4.streak).toBe(1);
    expect(day4.longestStreak).toBe(2);

    // Matrice 4×7 réelle (3 jours actifs sur 28 = 11 %)
    const matrix = buildReal28DayMatrix(
      day4.metrics.dailyActivityLog,
      new Date("2026-12-22T12:00:00Z")
    );
    expect(matrix).toHaveLength(4);
    matrix.forEach((week) => expect(week).toHaveLength(7));
    expect(
      compute28DayActivePercent(
        day4.metrics.dailyActivityLog,
        new Date("2026-12-22T12:00:00Z")
      )
    ).toBe(11);
  });

  it("n'étouffe pas un verdict faux du Jour 2+ derrière un toast de série", () => {
    const day1 = evaluateStudyAction(
      makeStats(),
      { type: "qcm_answer", correct: true },
      {
        todayKey: "2026-12-20",
        yesterdayKey: "2026-12-19",
        formattedDate: "20 déc. 2026",
      }
    ).nextStats;

    const day2Wrong = evaluateStudyAction(
      day1,
      { type: "qcm_answer", correct: false },
      FIXED_CTX
    );
    expect(day2Wrong.nextStats.streak).toBe(2);
    expect(day2Wrong.events).toContainEqual(
      expect.objectContaining({ type: "verdict", correct: false })
    );
    expect(
      day2Wrong.events.some((e) => e.type === "milestone" && e.kind === "streak")
    ).toBe(false);
  });

  it("isole general_bonus des métriques et combos QCM", () => {
    const start = makeStats({ comboByScope: { qcm: 4 } });
    const res = evaluateStudyAction(
      start,
      { type: "general_bonus", label: "Bonus éditorial" },
      { ...FIXED_CTX, xpOverride: 55 }
    );
    expect(res.xpAwarded).toBe(55);
    expect(res.nextStats.metrics.qcmSolved).toBe(0);
    expect(res.nextStats.metrics.qcmCorrect).toBe(0);
    expect(res.nextStats.comboByScope?.qcm).toBe(4);
  });

  it("prolonge resolveRankForXp au-delà de LV.30 (500 000 XP) pour une Ascension infinie réelle", () => {
    expect(PRESTIGE_RANKS).toHaveLength(30);
    expect(PRESTIGE_RANKS[29].maxXp).toBe(500000);
    expect(resolveRankForXp(499999).level).toBe(30);

    const lv32 = resolveRankForXp(590000);
    expect(lv32.level).toBe(32);
    expect(lv32.minXp).toBe(590000);
    expect(lv32.maxXp).toBe(680000);
    expect(resolveDragonAscension(lv32.level)).toBe(3);

    const lv36 = resolveRankForXp(950000);
    expect(lv36.level).toBe(36);
    expect(resolveDragonAscension(lv36.level)).toBe(4);
  });
});
