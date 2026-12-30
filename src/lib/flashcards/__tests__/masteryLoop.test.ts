import { describe, it, expect } from "vitest";
import {
  sattoloShuffle,
  createMasteryLoopState,
  advanceMasteryLoop,
  skipInMasteryLoop,
  removeCardFromMasteryLoop,
  getMasteryProgress,
} from "../masteryLoop";

describe("sattoloShuffle & MasteryLoop", () => {
  it("garantit qu'aucun élément ne reste à sa position initiale (Sattolo)", () => {
    const input = ["a", "b", "c", "d", "e", "f"];
    for (let run = 0; run < 20; run++) {
      const out = sattoloShuffle(input);
      expect(out).toHaveLength(input.length);
      expect(new Set(out)).toEqual(new Set(input));
      out.forEach((val, idx) => {
        expect(val).not.toBe(input[idx]);
      });
    }
  });

  it("maintient une carte notée 1 en session jusqu'à validation >= 2 sans double XP", () => {
    let state = createMasteryLoopState(["c1", "c2", "c3"]);
    const firstId = state.queue[0];

    // Échec sur la 1re carte
    const step1 = advanceMasteryLoop(state, 1);
    expect(step1.isComplete).toBe(false);
    expect(step1.requeued).toBe(true);
    expect(step1.shouldAwardXp).toBe(true);
    expect(step1.nextState.remediationIds).toContain(firstId);
    expect(step1.nextState.everFailedIds).toContain(firstId);
    expect(step1.nextState.queue).toContain(firstId);

    // Valide toutes les cartes restantes
    state = step1.nextState;
    let xpCount = 1;
    let guard = 0;
    while (state.queue.length > 0 && guard < 10) {
      const step = advanceMasteryLoop(state, 3);
      if (step.shouldAwardXp) xpCount++;
      state = step.nextState;
      guard++;
    }

    expect(state.queue).toHaveLength(0);
    expect(xpCount).toBe(3); // Jamais plus de 3 XP pour 3 cartes uniques
    expect(getMasteryProgress(state).pct).toBe(100);
    expect(state.everFailedIds).toEqual([firstId]);
  });

  it("repousse en fin de file avec skip et gère la suppression en cours de session", () => {
    const state = createMasteryLoopState(["c1", "c2", "c3"]);
    const head = state.queue[0];
    const skipped = skipInMasteryLoop(state);
    expect(skipped.queue[skipped.queue.length - 1]).toBe(head);

    const cleaned = removeCardFromMasteryLoop(skipped, head);
    expect(cleaned.queue).not.toContain(head);
    expect(cleaned.initialIds).toHaveLength(2);
  });
});
