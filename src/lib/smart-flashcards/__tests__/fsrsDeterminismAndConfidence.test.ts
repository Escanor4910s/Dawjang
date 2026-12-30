import { describe, expect, it, vi } from "vitest";
import {
  createInitialProgress,
  isConvictionError,
  mapOutcomeToFsrsRating,
  scheduleFsrs6Review,
} from "../fsrsAdapter";
import { DEFAULT_SMART_CONFIG } from "../types";

describe("Lot 1 — B2 (Flou FSRS-6 déterministe) & A1 (Confiance déclarée / Erreur de conviction)", () => {
  it("produit un intervalle FSRS-6 strictement déterministe sans dépendre de Math.random()", () => {
    const t0 = new Date("2026-12-26T10:00:00Z").getTime();
    const prog = {
      ...createInitialProgress("card-deterministic-42", "deck-1", 2, t0),
      fsrsState: 2 as const,
      stability: 12,
      fsrsDifficulty: 5,
      reps: 3,
      lastReviewAt: t0 - 10 * 24 * 60 * 60 * 1000,
    };

    const randomSpy = vi.spyOn(Math, "random");
    randomSpy.mockReturnValue(0.01);
    const runA = scheduleFsrs6Review(prog, 3, 0.9, t0);

    randomSpy.mockReturnValue(0.99);
    const runB = scheduleFsrs6Review(prog, 3, 0.9, t0);

    expect(runA.scheduledDays).toBe(runB.scheduledDays);
    expect(runA.dueAt).toBe(runB.dueAt);
    expect(randomSpy).not.toHaveBeenCalled();
    randomSpy.mockRestore();
  });

  it("varie légèrement le flou entre deux cartes différentes ayant le même historique (anti-empilement)", () => {
    const t0 = new Date("2026-12-26T10:00:00Z").getTime();
    const intervals = new Set<number>();
    for (let i = 0; i < 25; i++) {
      const prog = {
        ...createInitialProgress(`card-spread-${i}`, "deck-1", 2, t0),
        fsrsState: 2 as const,
        stability: 14,
        fsrsDifficulty: 5,
        reps: 2,
        lastReviewAt: t0 - 12 * 24 * 60 * 60 * 1000,
      };
      intervals.add(scheduleFsrs6Review(prog, 3, 0.9, t0).scheduledDays);
    }
    expect(intervals.size).toBeGreaterThan(1);
  });

  it("désactive confidenceMode par défaut dans DEFAULT_SMART_CONFIG", () => {
    expect(DEFAULT_SMART_CONFIG.confidenceMode).toBe(false);
  });

  it("calibre la note FSRS-6 selon la confiance déclarée et détecte les erreurs de conviction", () => {
    // Bonne réponse au hasard -> dégradée à Difficile (2), jamais Facile (4)
    expect(
      mapOutcomeToFsrsRating({
        status: "correct",
        movesUsed: 1,
        hintUsed: false,
        wasRemediation: false,
        confidence: "guess",
      })
    ).toBe(2);

    // Bonne réponse hésitante -> plafonnée à Bien (3), jamais Facile (4)
    expect(
      mapOutcomeToFsrsRating({
        status: "correct",
        movesUsed: 1,
        hintUsed: false,
        wasRemediation: false,
        confidence: "unsure",
      })
    ).toBe(3);

    // Bonne réponse sûre du 1er coup -> Facile (4)
    expect(
      mapOutcomeToFsrsRating({
        status: "correct",
        movesUsed: 1,
        hintUsed: false,
        wasRemediation: false,
        confidence: "confident",
      })
    ).toBe(4);

    // Rating explicite Facile (4) avec confiance "guess" -> plafonné à Difficile (2)
    expect(
      mapOutcomeToFsrsRating({
        status: "correct",
        movesUsed: 1,
        hintUsed: false,
        wasRemediation: false,
        explicitRating: 4,
        confidence: "guess",
      })
    ).toBe(2);

    // Erreur de conviction : sûr de soi + réponse fausse
    expect(isConvictionError("incorrect", "confident")).toBe(true);
    expect(isConvictionError("incorrect", "unsure")).toBe(false);
    expect(isConvictionError("incorrect", "guess")).toBe(false);
    expect(isConvictionError("incorrect", null)).toBe(false);
    expect(isConvictionError("correct", "confident")).toBe(false);
  });
});
