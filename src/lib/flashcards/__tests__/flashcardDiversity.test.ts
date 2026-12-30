import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_MODALITIES,
  buildFormatQuotaPlan,
  formatWaveQuotaDirective,
  kindToModalityBucket,
  liftInteractivePayload,
} from "../../../../supabase/functions/_shared/flashcard-diversity";

const ROOT = path.resolve(__dirname, "../../../..");

describe("Orchestrateur de diversité Flashcards v6 (flashcard-diversity)", () => {
  it("plafonne classic_rem <= 3 sur 16 cartes et répartit >= 6 formats interactifs distincts sur 2 vagues parallèles", () => {
    const plan = buildFormatQuotaPlan(16, ALL_MODALITIES, "relevance");

    expect(plan.maxClassicAllowed).toBeLessThanOrEqual(3);
    expect(plan.quotas.classic_rem ?? 0).toBeLessThanOrEqual(3);

    const interactiveEntries = Object.entries(plan.quotas).filter(
      ([mod, q]) => mod !== "classic_rem" && (q ?? 0) > 0
    );
    expect(interactiveEntries.length).toBeGreaterThanOrEqual(6);

    const sumQuotas = Object.values(plan.quotas).reduce((acc, v) => acc + (v ?? 0), 0);
    expect(sumQuotas).toBe(16);

    expect(plan.waves).toHaveLength(2);
    const sumWaves = plan.waves.reduce((acc, w) => acc + w.total, 0);
    expect(sumWaves).toBe(16);

    // Chaque vague porte un sous-ensemble compact de formats (pas le schéma géant complet)
    for (const wave of plan.waves) {
      expect(Object.keys(wave.quotas).length).toBeLessThanOrEqual(6);
      expect(formatWaveQuotaDirective(wave.quotas)).toContain("EXACTEMENT");
    }
  });

  it("met classic_rem à 0 sur un petit lot <= 4 quand des formats actifs sont activés", () => {
    const plan = buildFormatQuotaPlan(4, ALL_MODALITIES, "annales");
    expect(plan.maxClassicAllowed).toBe(0);
    expect(plan.quotas.classic_rem ?? 0).toBe(0);
    expect(plan.waves).toHaveLength(1);
    expect(plan.waves[0].total).toBe(4);
  });

  it("respecte un choix 100 % Recto/Verso classique si l'étudiant désactive tous les formats actifs", () => {
    const plan = buildFormatQuotaPlan(12, ["classic_rem"], "relevance");
    expect(plan.maxClassicAllowed).toBe(12);
    expect(plan.quotas).toEqual({ classic_rem: 12 });
    expect(plan.waves).toHaveLength(1);
  });

  it("remonte automatiquement un payload interactif mal imbriqué à la racine (liftInteractivePayload)", () => {
    const malformedRoot = {
      kind: "match_pairs",
      front: "Associez chaque déficit à son facteur",
      backSummary: "FVIII pour A, FIX pour B.",
      matchPairs: {
        instruction: "Associez chaque forme au facteur déficitaire",
        pairs: [
          { id: "p1", left: "Hémophilie A", right: "Facteur VIII" },
          { id: "p2", left: "Hémophilie B", right: "Facteur IX" },
          { id: "p3", left: "Maladie de Willebrand", right: "Facteur Willebrand" },
        ],
      },
    };

    const lifted = liftInteractivePayload(malformedRoot);
    expect(lifted.interactive).toBeDefined();
    expect((lifted.interactive as Record<string, unknown>).matchPairs).toEqual(
      malformedRoot.matchPairs
    );

    const liftedVersus = liftInteractivePayload({
      kind: "versus_match",
      versusMatch: { leftLabel: "A", rightLabel: "B", traits: [] },
    });
    expect((liftedVersus.interactive as Record<string, unknown>).versusMatch).toBeDefined();
  });

  it("mappe correctement chaque kind concret vers son bucket de quota", () => {
    expect(kindToModalityBucket("match_pairs")).toBe("match_pairs");
    expect(kindToModalityBucket("spot_the_error")).toBe("spot_the_error");
    expect(kindToModalityBucket("clue_ladder")).toBe("clue_ladder");
    expect(kindToModalityBucket("qa")).toBe("classic_rem");
    expect(kindToModalityBucket("concept")).toBe("classic_rem");
    expect(kindToModalityBucket("multi_list")).toBe("classic_rem");
  });

  it("verrouille l'absence de downgrade silencieux et le câblage des 3 nouveaux formats ludiques", () => {
    const edgeSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-flashcards-openai/index.ts"),
      "utf-8"
    );
    expect(edgeSrc).toContain("invalid_interactive_");
    expect(edgeSrc).toContain("buildWaveJsonSchema");
    expect(edgeSrc).toContain("buildFormatQuotaPlan");
    expect(edgeSrc).toContain("liftInteractivePayload");
    expect(edgeSrc).toContain("formatPlan.maxClassicAllowed");
    expect(edgeSrc).toContain("required: interactiveRequired");
    expect(edgeSrc).toContain("match_pairs");
    expect(edgeSrc).toContain("spot_the_error");
    expect(edgeSrc).toContain("clue_ladder");
    expect(edgeSrc).not.toContain('effectiveKind = backItems.length >= 2 ? "multi_set" : "qa"');

    const gamifiedSrc = fs.readFileSync(
      path.join(ROOT, "src/components/flashcards/GamifiedCardModalities.tsx"),
      "utf-8"
    );
    expect(gamifiedSrc).toContain("export const MatchPairsPlayer");
    expect(gamifiedSrc).toContain("export const SpotTheErrorPlayer");
    expect(gamifiedSrc).toContain("export const ClueLadderPlayer");
    expect(gamifiedSrc).not.toContain("transition-all");
    expect(gamifiedSrc).not.toContain("transition-[width]");
    expect(gamifiedSrc).not.toContain("border-l-2");

    const playerSrc = fs.readFileSync(
      path.join(ROOT, "src/components/flashcards/StudySessionPlayer.tsx"),
      "utf-8"
    );
    expect(playerSrc).toContain("MatchPairsPlayer");
    expect(playerSrc).toContain("SpotTheErrorPlayer");
    expect(playerSrc).toContain("ClueLadderPlayer");
    expect(playerSrc).toContain("playDragonSound");
    expect(playerSrc).toContain("CourseSourceHighlightSheet");
  });
});
