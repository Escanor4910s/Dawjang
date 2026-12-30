import { execFileSync } from "node:child_process";
// tests/dotLottieMascotArchitecture.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DRAGON_DOTLOTTIE_SRC,
  DRAGON_STATE_MACHINE_ID,
  MOOD_TO_CLIP_ID,
  MOOD_TO_SM_INDEX,
  STAGE_TO_THEME_ID,
  normalizeMoodToDotLottie,
} from "../src/gamification/mascot/dotLottieManifest";
import { RARITY_TOKENS, type BadgeRarity } from "../src/gamification/tokens";

const ROOT = path.resolve(__dirname, "..");

describe("Architecture Mascotte dotLottie (100 % gratuit, zéro Rive/GSAP)", () => {
  it("normalise tous les anciens alias d'humeurs V1/V2 vers les 11 états canoniques dotLottie", () => {
    expect(normalizeMoodToDotLottie("wrongWince")).toBe("wrong");
    expect(normalizeMoodToDotLottie("encourage")).toBe("wrong");
    expect(normalizeMoodToDotLottie("streakFire")).toBe("streak");
    expect(normalizeMoodToDotLottie("proudCoach")).toBe("proud");
    expect(normalizeMoodToDotLottie("trumpetFanfare")).toBe("celebrate");
    expect(normalizeMoodToDotLottie("unknown_mood")).toBe("idle");

    expect(Object.keys(MOOD_TO_SM_INDEX)).toHaveLength(11);
    expect(Object.keys(MOOD_TO_CLIP_ID)).toHaveLength(11);
    expect(Object.keys(STAGE_TO_THEME_ID)).toHaveLength(5);
    expect(DRAGON_DOTLOTTIE_SRC).toBe("/lottie/dawjang-dragon.lottie");
    expect(DRAGON_STATE_MACHINE_ID).toBe("DragonSM");
  });

  it("mappe réellement les 6 raretés de badges vers les 3 tons de halo (finit le bug dead-code 'royal')", () => {
    const rarities: BadgeRarity[] = [
      "bronze",
      "argent",
      "or",
      "platine",
      "obsidienne",
      "celeste",
    ];
    expect(Object.keys(RARITY_TOKENS)).toEqual(rarities);
    expect(RARITY_TOKENS.bronze.haloTone).toBe("emerald");
    expect(RARITY_TOKENS.or.haloTone).toBe("gold");
    expect(RARITY_TOKENS.obsidienne.haloTone).toBe("royal");
    expect(RARITY_TOKENS.celeste.haloTone).toBe("royal");
  });

  it("garantit zéro dépendance Rive, GSAP ou anciens sprites dragon-rig dans la couche mascotte", () => {
    const mascotFile = path.join(
      ROOT,
      "src",
      "gamification",
      "mascot",
      "DragonDotLottie.tsx"
    );
    expect(fs.existsSync(mascotFile)).toBe(true);
    const src = fs.readFileSync(mascotFile, "utf8");
    expect(src).toContain("@lottiefiles/dotlottie-react");
    expect(src).not.toContain("@rive-app");
    expect(src).not.toContain("gsap");
    expect(src).not.toContain("/images/dragon-rig/");
    expect(src).toContain('renderMode === "micro"');

    // Vérifie la purge définitive des assets morts
    expect(
      fs.existsSync(path.join(ROOT, "public", "rive", "dawjang-dragon.riv"))
    ).toBe(false);
    expect(
      fs.existsSync(path.join(ROOT, "public", "images", "mascot", "dragon-stage-5.jpg"))
    ).toBe(false);
    expect(
      fs.existsSync(path.join(ROOT, "public", "lottie", "dawjang-dragon.lottie"))
    ).toBe(true);
  });

  it("valide l'intégrité du graphe State Machine dragon_sm.json", () => {
    const smPath = path.join(ROOT, "assets", "lottie-src", "dragon_sm.json");
    expect(fs.existsSync(smPath)).toBe(true);
    const sm = JSON.parse(fs.readFileSync(smPath, "utf8")) as {
      initial: string;
      inputs: Array<{ name: string; type: string }>;
      states: Array<{ name: string; animation: string }>;
    };
    expect(sm.initial).toBe("idle");
    const inputNames = sm.inputs.map((i) => i.name);
    expect(inputNames).toContain("moodIndex");
    expect(inputNames).toContain("stage");
    expect(inputNames).toContain("tap");
    const stateNames = sm.states.map((s) => s.name);
    expect(stateNames).toEqual(
      expect.arrayContaining([
        "idle",
        "greeting",
        "focus",
        "celebrate",
        "wrong",
        "streak",
        "resting",
        "levelUp",
      ])
    );
  });

  it("auto-héberge le WASM dotLottie, autorise WASM/Worker dans le CSP et n'aliase plus sonner", async () => {
    const wasmPath = path.join(ROOT, "public", "lottie", "dotlottie-player.wasm");
    expect(fs.existsSync(wasmPath)).toBe(true);
    expect(fs.statSync(wasmPath).size).toBeGreaterThan(500_000);

    const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(indexHtml).toContain("'wasm-unsafe-eval'");
    expect(indexHtml).toContain("worker-src 'self' blob:");
    expect(indexHtml).toMatch(/connect-src[^;]*blob:/);

    const viteConfig = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    expect(viteConfig).not.toMatch(/["']sonner["']\s*:/);

    const realSonner = await import("sonner");
    expect(typeof realSonner.toast?.custom).toBe("function");
    expect(realSonner.Toaster).toBeTruthy();

    const mascotSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "DragonDotLottie.tsx"),
      "utf8"
    );
    expect(mascotSrc).toContain('"/lottie/dotlottie-player.wasm"');
    expect(mascotSrc).toContain('setWasmUrl(DRAGON_WASM_URL)');
    expect(mascotSrc).toContain("freeze()");
    expect(mascotSrc).toContain("unfreeze()");
  });

  it("vérifie les 121 transitions moodIndex + tap sur le vrai binaire dotlottie-player.wasm", () => {
    const out = execFileSync(process.execPath, [path.join(ROOT, "scripts", "verify-dragon-sm.mjs")], {
      encoding: "utf8",
      timeout: 30_000,
    });
    expect(out).toContain("Failures: 0");
    expect(out).toContain("DRAGON_SM_OK");
  });
});

