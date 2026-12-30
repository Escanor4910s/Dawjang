import { describe, it, expect } from "vitest";
import {
  createNewSrsState,
  scheduleReview,
  previewRatings,
  retrievability,
} from "../fsrs";
import { resolveInherentRigor } from "../adaptiveRigor";

const DAY = 86_400_000;

describe("FSRS-6 Scheduler & Inherent Adaptive Rigor", () => {
  const t0 = new Date("2026-12-27T09:00:00Z").getTime();

  it("planifie correctement une carte neuve selon les 4 notes", () => {
    const s0 = createNewSrsState(t0);
    const sAgain = scheduleReview(s0, 1, { now: t0, enableFuzz: false });
    const sGood = scheduleReview(s0, 3, { now: t0, enableFuzz: false });
    const sEasy = scheduleReview(s0, 4, { now: t0, enableFuzz: false });

    expect(sAgain.phase).toBe("learning");
    expect(sGood.phase).toBe("review");
    expect(sEasy.phase).toBe("review");
    expect(sEasy.dueAt).toBeGreaterThan(sGood.dueAt);
    expect(sGood.dueAt).toBeGreaterThan(sAgain.dueAt);
  });

  it("plafonne l'échéance avant la date d'examen (mode Exam Deadline)", () => {
    const deadline = t0 + 3 * DAY;
    const s0 = createNewSrsState(t0, deadline);
    const sEasy = scheduleReview(s0, 4, {
      now: t0,
      enableFuzz: false,
      examDeadlineAt: deadline,
    });
    expect(sEasy.dueAt).toBeLessThan(deadline);
    expect(sEasy.dueAt).toBeGreaterThan(t0);
  });

  it("applique la short-term stability sur les révisions le même jour", () => {
    const s0 = createNewSrsState(t0);
    const s1 = scheduleReview(s0, 3, { now: t0, enableFuzz: false });
    const s2 = scheduleReview(s1, 3, { now: t0 + 2 * 3_600_000, enableFuzz: false });
    expect(s2.sameDayReps).toBe(2);
    expect(s2.stability).toBeGreaterThanOrEqual(s1.stability);
  });

  it("décroît correctement la récupérabilité avec le temps", () => {
    const r1 = retrievability(1, 5);
    const r5 = retrievability(5, 5);
    const r20 = retrievability(20, 5);
    expect(r1).toBeGreaterThan(r5);
    expect(r5).toBeGreaterThan(r20);
    expect(r5).toBeCloseTo(0.9, 1);
  });

  it("escalade automatiquement la rigueur cognitive puis redescend en cas d'oubli", () => {
    const s0 = createNewSrsState(t0);
    expect(resolveInherentRigor(s0, t0)).toEqual({
      stage: "encoding",
      clozeTier: 1,
      freeRecallFirst: false,
      allowHint: true,
    });

    // Après 1 bonne révision -> consolidation
    const s1 = scheduleReview(s0, 3, { now: t0, enableFuzz: false });
    const r1 = resolveInherentRigor(s1, t0 + DAY);
    expect(r1.stage).toBe("consolidation");
    expect(r1.freeRecallFirst).toBe(true);
    expect(r1.clozeTier).toBe(2);

    // Après 3 bonnes révisions -> maîtrise (sans indice)
    const s2 = scheduleReview(s1, 3, { now: t0 + 3 * DAY, enableFuzz: false });
    const s3 = scheduleReview(s2, 3, { now: t0 + 10 * DAY, enableFuzz: false });
    const r3 = resolveInherentRigor(s3, t0 + 11 * DAY);
    expect(r3.stage).toBe("mastery");
    expect(r3.allowHint).toBe(false);
    expect(r3.clozeTier).toBe(3);

    // Après un oubli (rating 1 -> relearning) -> redescend en encoding
    const sLapse = scheduleReview(s3, 1, { now: t0 + 15 * DAY, enableFuzz: false });
    expect(sLapse.phase).toBe("relearning");
    const rLapse = resolveInherentRigor(sLapse, t0 + 15 * DAY);
    expect(rLapse.stage).toBe("encoding");
    expect(rLapse.allowHint).toBe(true);
    expect(rLapse.freeRecallFirst).toBe(false);
  });

  it("fournit un aperçu lisible des 4 délais", () => {
    const preview = previewRatings(createNewSrsState(t0), t0, 0.9);
    expect(preview[1]).toContain("min");
    expect(preview[3]).toMatch(/\d+\s+j/);
  });
});
