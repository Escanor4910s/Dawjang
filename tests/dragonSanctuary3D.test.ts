// tests/dragonSanctuary3D.test.ts
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DRAGON_EQUIPMENT_SLOTS,
  DRAGON_STAGE_MANIFEST,
  computeEvolutionTimelineFill,
  formatCompactXpThreshold,
  getEquippedSlotsForLevel,
  getStageManifest,
  resolveDragonStageEvolutionProgress,
} from "../src/gamification/mascot/dragonStageManifest";
import {
  DRAGON_DRACO_DECODER_PATH,
  resolveAnimationClipName,
} from "../src/gamification/mascot/dragon3dHelpers";
import { DRAGON_EVOLUTION_STAGES } from "../src/components/mascot/DawJangDragonMascot";
import { getStagePosterSrc } from "../src/gamification/mascot/dotLottieManifest";

const ROOT = path.resolve(__dirname, "..");

describe("Sanctuaire du Dragon 3D — Manifeste Unique, Draco Local, Atelier & Script Blender", () => {
  it("définit 5 stades cohérents dans DRAGON_STAGE_MANIFEST avec 5 portraits PNG transparents réels sur disque", () => {
    expect(DRAGON_STAGE_MANIFEST).toHaveLength(5);
    expect(DRAGON_STAGE_MANIFEST.map((s) => s.minLevel)).toEqual([1, 3, 7, 12, 18]);
    expect(DRAGON_STAGE_MANIFEST.map((s) => s.nextLevel)).toEqual([3, 7, 12, 18, null]);

    for (const entry of DRAGON_STAGE_MANIFEST) {
      expect(entry.modelUrl).toBe(`/models/dragon-stage-${entry.stage}.glb`);
      expect(entry.portraitUrl).toBe(`/images/mascot/dragon-stage-${entry.stage}.png`);
      const diskPath = path.join(ROOT, "public", entry.portraitUrl.replace(/^\//, ""));
      expect(fs.existsSync(diskPath)).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(20_000);
      expect(getStageManifest(entry.stage)).toEqual(entry);
    }
  });

  it("garantit une source de vérité unique entre Arbre, Sanctuaire, DawJangDragonMascot et dotLottieManifest", () => {
    expect(DRAGON_EVOLUTION_STAGES).toHaveLength(DRAGON_STAGE_MANIFEST.length);
    for (const entry of DRAGON_STAGE_MANIFEST) {
      const legacyStage = DRAGON_EVOLUTION_STAGES[entry.stage - 1];
      expect(legacyStage.imageSrc).toBe(entry.portraitUrl);
      expect(getStagePosterSrc(entry.stage)).toBe(entry.portraitUrl);
    }
  });

  it("débloque exactement les 4 pièces d'équipement PBR (slot_gem, slot_scarf, slot_crown, slot_halo) aux bons niveaux", () => {
    expect(DRAGON_EQUIPMENT_SLOTS.map((s) => s.glbNodeName)).toEqual([
      "slot_gem",
      "slot_scarf",
      "slot_crown",
      "slot_halo",
    ]);
    expect(getEquippedSlotsForLevel(1)).toEqual([]);
    expect(getEquippedSlotsForLevel(2)).toEqual([]);
    expect(getEquippedSlotsForLevel(3)).toEqual(["gem"]);
    expect(getEquippedSlotsForLevel(6)).toEqual(["gem"]);
    expect(getEquippedSlotsForLevel(7)).toEqual(["gem", "scarf"]);
    expect(getEquippedSlotsForLevel(12)).toEqual(["gem", "scarf", "crown"]);
    expect(getEquippedSlotsForLevel(18)).toEqual(["gem", "scarf", "crown", "halo"]);
    expect(getEquippedSlotsForLevel(36)).toEqual(["gem", "scarf", "crown", "halo"]);
  });

  it("calcule une progression monotone sur la frise d'évolution (0 à 1 de LV.1 à LV.18+)", () => {
    expect(computeEvolutionTimelineFill(1)).toBe(0);
    expect(computeEvolutionTimelineFill(2)).toBeCloseTo(0.1, 4);
    expect(computeEvolutionTimelineFill(3)).toBeCloseTo(0.2, 4);
    expect(computeEvolutionTimelineFill(7)).toBeCloseTo(0.4, 4);
    expect(computeEvolutionTimelineFill(12)).toBeCloseTo(0.6, 4);
    expect(computeEvolutionTimelineFill(18)).toBe(1);
    expect(computeEvolutionTimelineFill(36)).toBe(1);

    let prev = -1;
    for (let lv = 1; lv <= 36; lv++) {
      const ratio = computeEvolutionTimelineFill(lv);
      expect(ratio).toBeGreaterThanOrEqual(prev);
      expect(ratio).toBeLessThanOrEqual(1);
      prev = ratio;
    }
  });

  it("sélectionne le bon clip squelettique pour chaque posture avec repli propre vers Idle puis premier clip", () => {
    const names = ["Armature|Idle_Loop", "Armature|Roar_Fire", "Armature|Sleep_Nest", "Armature|Victory_Celebrate"];
    expect(resolveAnimationClipName(names, "roar")).toBe("Armature|Roar_Fire");
    expect(resolveAnimationClipName(names, "celebrate")).toBe("Armature|Victory_Celebrate");
    expect(resolveAnimationClipName(names, "sleep")).toBe("Armature|Sleep_Nest");
    expect(resolveAnimationClipName(names, "focus")).toBe("Armature|Idle_Loop");
    expect(resolveAnimationClipName(["WingFlap_01"], "roar")).toBe("WingFlap_01");
    expect(resolveAnimationClipName([], "idle")).toBeNull();
  });

  it("auto-héberge le décodeur Draco localement (/draco/) et évite tout HDR CDN bloqué par le CSP", () => {
    expect(DRAGON_DRACO_DECODER_PATH).toBe("/draco/");
    expect(fs.existsSync(path.join(ROOT, "public", "draco", "draco_decoder.wasm"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "public", "draco", "draco_wasm_wrapper.js"))).toBe(true);

    const canvasSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "Dragon3DCanvas.tsx"),
      "utf8"
    );
    expect(canvasSrc).toContain("useGLTF(modelUrl, DRAGON_DRACO_DECODER_PATH)");
    expect(canvasSrc).toContain("SkeletonUtils.clone");
    expect(canvasSrc).toContain("Lightformer");
    expect(canvasSrc).not.toContain('preset="studio"');

    const viteConfig = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    expect(viteConfig).toContain("/models/");
    expect(viteConfig).toContain("/draco/");
  });

  it("branche DragonSanctuaryAtelier dans DragonStudioTab et conserve le simulateur temps réel", () => {
    const tabSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "ui", "pantheon", "DragonStudioTab.tsx"),
      "utf8"
    );
    expect(tabSrc).toContain("DragonSanctuaryAtelier");
    expect(tabSrc).not.toContain("DragonNestStage");
    expect(tabSrc).toContain("scheduleTier3DemoCelebration");
    expect(tabSrc).toContain("dispatchGamificationFeedback");

    const atelierSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "ui", "pantheon", "DragonSanctuaryAtelier.tsx"),
      "utf8"
    );
    expect(atelierSrc).toContain("DRAGON_STAGE_MANIFEST");
    expect(atelierSrc).toContain("Dragon3DViewport");
    expect(atelierSrc).toContain('locales="fr-FR"');
  });

  it("fournit le script Blender headless complet synchronisé sur les 5 stades et 4 équipements", () => {
    const pyPath = path.join(ROOT, "scripts", "blender", "render_dragon_stages.py");
    expect(fs.existsSync(pyPath)).toBe(true);
    const pySrc = fs.readFileSync(pyPath, "utf8");
    for (let stage = 1; stage <= 5; stage++) {
      expect(pySrc).toContain(`"dragon-stage-${stage}"`);
    }
    for (const slot of DRAGON_EQUIPMENT_SLOTS) {
      expect(pySrc).toContain(`"${slot.glbNodeName}"`);
    }
    expect(pySrc).toContain("export_draco_mesh_compression_enable=True");
    expect(pySrc).toContain("BLENDER_EEVEE_NEXT");
  });

  it("corrige le bug de caméra figée, webglcontextlost, ContactShadows frames=1, delta clamp et memo Environment dans Dragon3DCanvas", () => {
    const canvasSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "Dragon3DCanvas.tsx"),
      "utf8"
    );
    // Critical #1: StageCameraRig réactif via useThree
    expect(canvasSrc).toContain("StageCameraRig");
    expect(canvasSrc).toContain("useThree");
    // Critical #3: pas de double-scaling et pieds alignés sur le sol
    for (const entry of DRAGON_STAGE_MANIFEST) {
      expect(entry.modelScale).toBe(1);
    }
    expect(canvasSrc).toContain("position={[0, -1, 0]}");
    expect(canvasSrc).toContain("position={[0, -1.02, 0]}");
    // Important #3: gestion webglcontextlost
    expect(canvasSrc).toContain("webglcontextlost");
    // Important #6: ContactShadows frames={1}, Environment mémoïsé, clamp delta
    expect(canvasSrc).toContain("frames={1}");
    expect(canvasSrc).toContain("StudioEnvironment");
    expect(canvasSrc).toContain("Math.min(delta, 0.05)");
    // Important #7: pointLight teinté par la relique inspectée
    expect(canvasSrc).toContain("highlightedSpec?.accentHex");
  });

  it("corrige les 2 bugs critiques du script Blender (view_layer.update avant matrix_world et scale de root.location)", () => {
    const pySrc = fs.readFileSync(
      path.join(ROOT, "scripts", "blender", "render_dragon_stages.py"),
      "utf8"
    );
    // Critical #2: view_layer.update() avant world_mat = obj.matrix_world.copy()
    const fnIdx = pySrc.indexOf("def attach_object_preserving_world");
    const updateIdx = pySrc.indexOf("bpy.context.view_layer.update()", fnIdx);
    const copyIdx = pySrc.indexOf("world_mat = obj.matrix_world.copy()", fnIdx);
    expect(updateIdx).toBeGreaterThan(fnIdx);
    expect(updateIdx).toBeLessThan(copyIdx);

    // Critical #3: root.location est aussi mis à l'échelle par s pour garder les pieds sur Z=0
    expect(pySrc).toContain("base_location = root.location.copy()");
    expect(pySrc).toContain("base_location.z * s");
  });

  it("corrige l'anneau d'évolution non-clippé, le responsive 360px, layoutId scopé, reducedMotion et a11y dans DragonSanctuaryAtelier", () => {
    const atelierSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "ui", "pantheon", "DragonSanctuaryAtelier.tsx"),
      "utf8"
    );
    // Critical #4: evolution-active-ring hors du conteneur overflow-hidden
    expect(atelierSrc).not.toMatch(/overflow-hidden[\s\S]{0,360}evolution-active-ring/);
    // Critical #5: cercles responsives sur mobile 360px
    expect(atelierSrc).toContain("h-9 w-9");
    // Important #4 & #5: useId pour layoutId scopés + guard reducedMotion
    expect(atelierSrc).toContain("useId()");
    expect(atelierSrc).toContain("aria-live=\"polite\"");
    // Important #7: nœud Ascension cliquable au clavier/tactile + relique verrouillée n'illumine pas le dragon
    expect(atelierSrc).toContain("inspectedAscension");
    expect(atelierSrc).toContain("activeHighlightSlot");
  });

  it("évite le split de cache Workbox sur /draco/ et met en cache les sondes HEAD dans Dragon3DViewport", () => {
    const viteConfig = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    const idx3d = viteConfig.indexOf("static-3d-v1");
    const idxLottie = viteConfig.indexOf("static-lottie-v1");
    expect(idx3d).toBeGreaterThan(-1);
    expect(idxLottie).toBeGreaterThan(-1);
    expect(idx3d).toBeLessThan(idxLottie);

    const vpSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "Dragon3DViewport.tsx"),
      "utf8"
    );
    expect(vpSrc).toContain("glbAvailabilityCache");
    expect(vpSrc).toContain("webglContextLost");
    expect(vpSrc).toContain("onModeChangeRef");
  });

  it("distingue visuellement et mathématiquement les 5 stades selon le niveau ET l'XP cumulée", () => {
    expect(DRAGON_STAGE_MANIFEST.map((s) => s.romanNumeral)).toEqual([
      "I",
      "II",
      "III",
      "IV",
      "V",
    ]);
    expect(DRAGON_STAGE_MANIFEST.map((s) => s.minXp)).toEqual([
      0, 800, 5800, 24200, 80000,
    ]);
    expect(
      new Set(DRAGON_STAGE_MANIFEST.map((s) => s.ambientGlowHex)).size
    ).toBe(5);
    expect(
      DRAGON_STAGE_MANIFEST.map((s) => s.signatureSlots.length)
    ).toEqual([0, 1, 2, 3, 4]);

    expect(formatCompactXpThreshold(0)).toBe("0 XP");
    expect(formatCompactXpThreshold(800)).toBe("800 XP");
    expect(formatCompactXpThreshold(5800)).toBe("5,8k XP");
    expect(formatCompactXpThreshold(24200)).toBe("24k XP");
    expect(formatCompactXpThreshold(80000)).toBe("80k XP");

    // Stade I : 0 XP -> 400 XP (50%) -> 680 XP (85%, imminent)
    const s1Mid = resolveDragonStageEvolutionProgress(1, 400);
    expect(s1Mid.stage).toBe(1);
    expect(s1Mid.stageProgressRatio).toBeCloseTo(0.5, 4);
    expect(s1Mid.xpRemainingToNextStage).toBe(400);
    expect(s1Mid.isEvolutionImminent).toBe(false);

    const s1Imminent = resolveDragonStageEvolutionProgress(2, 680);
    expect(s1Imminent.stage).toBe(1);
    expect(s1Imminent.isEvolutionImminent).toBe(true);
    expect(s1Imminent.xpRemainingToNextStage).toBe(120);

    // Stade II -> V aux seuils exacts d'XP
    expect(resolveDragonStageEvolutionProgress(3, 800).stage).toBe(2);
    expect(resolveDragonStageEvolutionProgress(7, 5800).stage).toBe(3);
    expect(resolveDragonStageEvolutionProgress(12, 24200).stage).toBe(4);
    const s5 = resolveDragonStageEvolutionProgress(18, 80000);
    expect(s5.stage).toBe(5);
    expect(s5.stageProgressRatio).toBe(1);
    expect(s5.nextManifest).toBeNull();
    expect(s5.isEvolutionImminent).toBe(false);

    // Repli sans totalXp (via niveau + pourcentage de niveau)
    const fallback = resolveDragonStageEvolutionProgress(2, undefined, 50);
    expect(fallback.stage).toBe(1);
    expect(fallback.stageProgressRatio).toBeCloseTo(0.75, 4);

    // Vérifie que le rig 3D sculpté possède 5 palettes distinctes + l'anneau XP 3D
    const rigSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "DragonSculpt3DRig.ts"),
      "utf8"
    );
    const scaleHexMatches = [...rigSrc.matchAll(/scaleHex:\s*"(#[0-9A-Fa-f]{6})"/g)].map(
      (m) => m[1]
    );
    expect(scaleHexMatches).toHaveLength(5);
    expect(new Set(scaleHexMatches).size).toBe(5);
    expect(rigSrc).toContain("applyXpProgress");
    expect(rigSrc).toContain("xpRingSegments");
  });

  it("intègre le moteur de textures PBR normales procédurales, la sculpture organique et une UI Sanctuaire anti-AI-slop", () => {
    const materialsSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "dragonSculptMaterials.ts"),
      "utf8"
    );
    expect(materialsSrc).toContain("createSculptedScaleTextureSet");
    expect(materialsSrc).toContain("createExpressiveEyeballTexture");
    expect(materialsSrc).toContain("createEggshellCanvasTexture");
    expect(materialsSrc).toContain("applySculptRimSheen");

    const rigSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "DragonSculpt3DRig.ts"),
      "utf8"
    );
    expect(rigSrc).toContain("buildTaperedTubeGeometry");
    expect(rigSrc).toContain("buildCrackedEggshellGeometry");
    expect(rigSrc).toContain("hasCelestialAstrolabe");

    const atelierSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "ui", "pantheon", "DragonSanctuaryAtelier.tsx"),
      "utf8"
    );
    expect(atelierSrc).not.toContain("blur-[110px]");
    expect(atelierSrc).toContain("DragonVectorMascot");
    expect(atelierSrc).not.toContain("st.portraitUrl");

    const stage2DSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "Dragon2DPortraitStage.tsx"),
      "utf8"
    );
    expect(stage2DSrc).toContain("DragonVectorMascot");
    expect(stage2DSrc).not.toContain("<img");
    expect(stage2DSrc).toContain('data-dragon-viewport="2d"');

    const vectorSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "DragonVectorMascot.tsx"),
      "utf8"
    );
    expect(vectorSrc).toContain("requestAnimationFrame");
    expect(vectorSrc).toContain("leftWingRef");
    expect(vectorSrc).toContain("tailRef");
    expect(vectorSrc).toContain("leftPupilRef");
    expect(vectorSrc).toContain("leftLidRef");

    const mascotSrc = fs.readFileSync(
      path.join(ROOT, "src", "components", "mascot", "DawJangDragonMascot.tsx"),
      "utf8"
    );
    expect(mascotSrc).toContain("Dragon2DPortraitStage");
    expect(mascotSrc).toContain("DragonVectorMascot");
    expect(mascotSrc).not.toContain("DragonSculpt3DCanvas");
    expect(mascotSrc).not.toContain("stageInfo.imageSrc");

    const viewportSrc = fs.readFileSync(
      path.join(ROOT, "src", "gamification", "mascot", "Dragon3DViewport.tsx"),
      "utf8"
    );
    expect(viewportSrc).toContain("Dragon2DPortraitStage");
    expect(viewportSrc).not.toContain("DragonSculpt3DCanvas");
    expect(viewportSrc).toContain('case "wrong"');
    expect(viewportSrc).toContain('"wrongWince"');

    // Vérifie les états émotionnels dynamiques (Concentration, Succès, Échec) + micro-animations articulées
    expect(vectorSrc).toContain("resolveDragonEmotionalState");
    expect(vectorSrc).toContain("leftBrowRef");
    expect(vectorSrc).toContain("rightBrowRef");
    expect(vectorSrc).toContain("leftLowerLidRef");
    expect(vectorSrc).toContain("rightLowerLidRef");
    expect(vectorSrc).toContain("focusReticleRef");
    expect(vectorSrc).toContain("successRaysRef");
    expect(vectorSrc).toContain("failureAccentRef");
    expect(vectorSrc).toContain("failureHeadShakeDeg");
    expect(vectorSrc).toContain("data-dragon-emotion={emotion}");

    // Vérifie les micro-interactions Duolingo (rebond ressort, clignements/clin d'œil, lueurs de validation)
    expect(vectorSrc).toContain("springAccel");
    expect(vectorSrc).toContain("validationRingRef");
    expect(vectorSrc).toContain("bodyValidationSheenRef");
    expect(vectorSrc).toContain("headValidationSheenRef");
    expect(vectorSrc).toContain("crestFlareRef");
    expect(vectorSrc).toContain("leftLidCreaseRef");
    expect(vectorSrc).toContain('activeBlinkKind === "wink"');

    expect(stage2DSrc).toContain("hovered={isHovered}");
    expect(stage2DSrc).toContain("pressed={isPressed}");
    expect(stage2DSrc).toContain("validationNonce={validationNonce}");

    expect(atelierSrc).toContain('{ id: "focus", label: "Focus" }');
    expect(atelierSrc).toContain('{ id: "celebrate", label: "Succès" }');
    expect(atelierSrc).toContain('{ id: "wrong", label: "Échec" }');
  });
});
