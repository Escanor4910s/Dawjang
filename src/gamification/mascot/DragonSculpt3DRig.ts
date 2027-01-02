// src/gamification/mascot/DragonSculpt3DRig.ts
// Sculpture 3D procédurale haute précision en Three.js pour la mascotte DawJang :
// - Textures PBR 512×512 avec normal maps Sobel & roughness maps (écailles, ventre, cornes annelées)
// - Anatomie organique fidèle à l'identité DawJang : museau crème sculpté, sourire avec crocs & langue,
//   grands yeux expressifs 1024×512 à reflets cristallins, paupières sup/inf, nageoires d'oreilles,
//   cornes effilées annelées, ailes palmées à 4 phalanges + griffes d'or, mains et pieds à 3 griffes.
// - 5 stades immédiatement reconnaissables :
//   I. Dragonnet dans sa coquille d'œuf céramique à chevrons terracotta
//   II. Wyverne agile hors de l'œuf aux ailes terracotta déployées
//   III. Dragon Érudit aux lunettes en laiton, écharpe tissée et cornes baguées
//   IV. Dragon Impérial au camail velours cramoisi brodé d'or et oreilles palmées
//   V. Grand Dragon Céleste en lévitation, cape royale, couronne et astrolabe céleste gravé
// - Socle muséal basalte & laiton avec anneau XP à 24 graduations lumineuses (zéro GC en boucle).

import * as THREE from "three";
import {
  applySculptRimSheen,
  createAcademicScarfTexture,
  createEggshellCanvasTexture,
  createExpressiveEyeballTexture,
  createRibbedHornTextureSet,
  createSculptedBellyTextureSet,
  createSculptedScaleTextureSet,
} from "@/gamification/mascot/dragonSculptMaterials";
import type { DragonEquipmentSlotId } from "@/gamification/mascot/dragonStageManifest";
import {
  getAuraFinishSpec,
  type DragonAuraFinishId,
} from "@/gamification/mascot/dragonCustomizationStore";
import type { DragonStageNumber } from "@/gamification/tokens";
import type { DragonMood } from "@/lib/dragonEventBus";

export interface DragonRigOptions {
  stage: DragonStageNumber;
  ascension: number;
  equippedSlots: readonly DragonEquipmentSlotId[];
  highlightSlot: DragonEquipmentSlotId | null;
  auraFinish: DragonAuraFinishId;
  locked: boolean;
  /** Progression normalisée [0..1] en XP au sein du stade courant vers le stade suivant */
  xpProgress?: number;
  maxAnisotropy: number;
  isSoftwareGl: boolean;
}

export interface DragonAnimInput {
  elapsed: number;
  delta: number;
  mood: DragonMood;
  isSpeaking: boolean;
  lookX: number;
  lookY: number;
  orbitYawOffset: number;
  orbitPitchOffset?: number;
  tapBoost: number; // 0..1 decays smoothly after click/pet
  highlightSlot: DragonEquipmentSlotId | null;
  xpProgress?: number;
  reduced: boolean;
}

export interface StageCameraFraming {
  cameraY: number;
  lookAtY: number;
  distance: number;
}

interface StageAnatomyProfile {
  bodyScale: [number, number, number];
  headScale: number;
  neckLength: number;
  wingSpan: number;
  wingChord: number;
  hornStyle: "bud" | "wyvern" | "scholar" | "imperial" | "celestial";
  earStyle: "tiny" | "pointed" | "finned";
  hoverHeight: number;
  scaleHex: string;
  scaleSecondaryHex: string;
  scaleHighlightHex: string;
  bellyHex: string;
  membraneHex: string;
  hornBaseHex: string;
  hornTipHex: string;
  irisDeepHex: string;
  irisGlowHex: string;
  accentMetalHex: string;
  rimSheenHex: string;
  pedestalAccentHex: string;
  inEggshell: boolean;
  hasSpectacles: boolean;
  hasImperialMantle: boolean;
  hasRoyalCape: boolean;
  hasCelestialAstrolabe: boolean;
  hasFloatingFeathers: boolean;
  framing: StageCameraFraming;
}

const STAGE_PROFILES: Record<DragonStageNumber, StageAnatomyProfile> = {
  1: {
    // Stade I — Dragonnet d'Émeraude : blotti dans sa coquille céramique à chevrons terracotta
    bodyScale: [0.92, 0.84, 0.92],
    headScale: 1.24,
    neckLength: 0.42,
    wingSpan: 0.62,
    wingChord: 0.68,
    hornStyle: "bud",
    earStyle: "tiny",
    hoverHeight: 0.0,
    scaleHex: "#2AB57D",
    scaleSecondaryHex: "#157C56",
    scaleHighlightHex: "#7CE8B5",
    bellyHex: "#FDF3DF",
    membraneHex: "#E86F42",
    hornBaseHex: "#F4BD49",
    hornTipHex: "#FFF0B3",
    irisDeepHex: "#123C2D",
    irisGlowHex: "#34D399",
    accentMetalHex: "#EAB84A",
    rimSheenHex: "#6EE7B7",
    pedestalAccentHex: "#34D399",
    inEggshell: true,
    hasSpectacles: false,
    hasImperialMantle: false,
    hasRoyalCape: false,
    hasCelestialAstrolabe: false,
    hasFloatingFeathers: false,
    framing: { cameraY: 1.32, lookAtY: 0.94, distance: 4.15 },
  },
  2: {
    // Stade II — Wyverne de l'Atelier : agile hors de l'œuf, grandes ailes terracotta & cornes annelées
    bodyScale: [0.94, 0.96, 0.96],
    headScale: 1.12,
    neckLength: 0.66,
    wingSpan: 1.06,
    wingChord: 0.96,
    hornStyle: "wyvern",
    earStyle: "pointed",
    hoverHeight: 0.01,
    scaleHex: "#22A373",
    scaleSecondaryHex: "#126E4D",
    scaleHighlightHex: "#6CE0AD",
    bellyHex: "#FCF0D8",
    membraneHex: "#E3663C",
    hornBaseHex: "#F2B63F",
    hornTipHex: "#FFE89E",
    irisDeepHex: "#11382B",
    irisGlowHex: "#4ADE80",
    accentMetalHex: "#E5A93B",
    rimSheenHex: "#F59E0B",
    pedestalAccentHex: "#E86F43",
    inEggshell: false,
    hasSpectacles: false,
    hasImperialMantle: false,
    hasRoyalCape: false,
    hasCelestialAstrolabe: false,
    hasFloatingFeathers: false,
    framing: { cameraY: 1.44, lookAtY: 1.06, distance: 4.75 },
  },
  3: {
    // Stade III — Dragon Érudit : port fier de mentor, écailles sarcelle-émeraude, lunettes en laiton
    bodyScale: [0.96, 1.04, 0.96],
    headScale: 1.06,
    neckLength: 0.82,
    wingSpan: 1.18,
    wingChord: 1.04,
    hornStyle: "scholar",
    earStyle: "pointed",
    hoverHeight: 0.02,
    scaleHex: "#188D6E",
    scaleSecondaryHex: "#0D5A49",
    scaleHighlightHex: "#5EEAD4",
    bellyHex: "#FBF0DA",
    membraneHex: "#E26C3B",
    hornBaseHex: "#F0B843",
    hornTipHex: "#FEF0B5",
    irisDeepHex: "#0E3438",
    irisGlowHex: "#2DD4BF",
    accentMetalHex: "#E6B43C",
    rimSheenHex: "#2DD4BF",
    pedestalAccentHex: "#2DD4BF",
    inEggshell: false,
    hasSpectacles: true,
    hasImperialMantle: false,
    hasRoyalCape: false,
    hasCelestialAstrolabe: false,
    hasFloatingFeathers: false,
    framing: { cameraY: 1.54, lookAtY: 1.16, distance: 5.15 },
  },
  4: {
    // Stade IV — Dragon Impérial : camail velours cramoisi brodé d'or, oreilles palmées, envergure royale
    bodyScale: [1.02, 1.08, 1.0],
    headScale: 1.04,
    neckLength: 0.88,
    wingSpan: 1.34,
    wingChord: 1.14,
    hornStyle: "imperial",
    earStyle: "finned",
    hoverHeight: 0.04,
    scaleHex: "#1B8A68",
    scaleSecondaryHex: "#0F5541",
    scaleHighlightHex: "#6EE7B7",
    bellyHex: "#FCEFCE",
    membraneHex: "#DC5E36",
    hornBaseHex: "#F4BA41",
    hornTipHex: "#FFF0AA",
    irisDeepHex: "#103527",
    irisGlowHex: "#FBBF24",
    accentMetalHex: "#F5BD41",
    rimSheenHex: "#F59E0B",
    pedestalAccentHex: "#E06D3B",
    inEggshell: false,
    hasSpectacles: false,
    hasImperialMantle: true,
    hasRoyalCape: false,
    hasCelestialAstrolabe: false,
    hasFloatingFeathers: false,
    framing: { cameraY: 1.62, lookAtY: 1.24, distance: 5.6 },
  },
  5: {
    // Stade V — Grand Dragon Céleste : cape royale cramoisie & or, astrolabe céleste gravé, lévitation douce
    bodyScale: [1.04, 1.12, 1.02],
    headScale: 1.04,
    neckLength: 0.92,
    wingSpan: 1.44,
    wingChord: 1.2,
    hornStyle: "celestial",
    earStyle: "finned",
    hoverHeight: 0.11,
    scaleHex: "#1E9A74",
    scaleSecondaryHex: "#0E5D47",
    scaleHighlightHex: "#A7F3D0",
    bellyHex: "#FFF5DF",
    membraneHex: "#E56638",
    hornBaseHex: "#F7C548",
    hornTipHex: "#FFF5C2",
    irisDeepHex: "#0D3326",
    irisGlowHex: "#FDE047",
    accentMetalHex: "#F9CB4C",
    rimSheenHex: "#FDE047",
    pedestalAccentHex: "#F5BD41",
    inEggshell: false,
    hasSpectacles: false,
    hasImperialMantle: true,
    hasRoyalCape: true,
    hasCelestialAstrolabe: true,
    hasFloatingFeathers: true,
    framing: { cameraY: 1.78, lookAtY: 1.38, distance: 6.15 },
  },
};

export function getStageCameraFraming(
  stage: DragonStageNumber
): StageCameraFraming {
  return STAGE_PROFILES[stage].framing;
}

// Helpers pré-alloués hors boucle (zéro GC en animation)
const _dummy = new THREE.Object3D();
const _sparkColor = new THREE.Color();

/**
 * Construit un tube organique effilé (BufferGeometry sur mesure) le long d'une courbe 3D,
 * avec option de stries annelées (pour cornes, phalanges d'ailes et griffes sculptées).
 */
function buildTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 12,
  ribCount = 0,
  ribDepth = 0
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Effilement organique doux + relief annelé optionnel
    let r = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));
    if (ribCount > 0 && ribDepth > 0) {
      const ribWave = Math.sin(t * Math.PI * 2 * ribCount);
      r *= 1 + ribWave * ribDepth * (1 - t * 0.55);
    }

    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      v.set(
        pt.x + r * (cos * N.x + sin * B.x),
        pt.y + r * (cos * N.y + sin * B.y),
        pt.z + r * (cos * N.z + sin * B.z)
      );
      positions.push(v.x, v.y, v.z);
      uvs.push(t, j / radialSegments);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Construit la coquille d'œuf céramique cassée en dents de scie pour le Stade I (Dragonnet).
 */
function buildCrackedEggshellGeometry(): THREE.BufferGeometry {
  const radialSegs = 48;
  const heightSegs = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = fond de l'œuf, 1 = bord supérieur brisé
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      // Découpe organique en dents de scie autour du bord supérieur
      const crackPeak =
        Math.abs(((u * 7) % 1) - 0.5) * 0.24 + Math.sin(theta * 3) * 0.04;
      const maxY = 0.64 + crackPeak;
      const y = 0.09 + v * maxY;

      // Profil ovoïde plein et rassurant
      const normY = THREE.MathUtils.clamp((y - 0.09) / 0.86, 0, 1);
      const profileR = Math.sin(Math.pow(normY, 0.72) * Math.PI * 0.82) * 0.74;
      const r = iy === 0 ? 0.04 : Math.max(0.06, profileR);

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u, 1 - v);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = (iy + 1) * stride + ix;
      const c = (iy + 1) * stride + (ix + 1);
      const d = iy * stride + (ix + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.49
    );
    grad.addColorStop(0, "rgba(4, 10, 8, 0.52)");
    grad.addColorStop(0.58, "rgba(4, 10, 8, 0.2)");
    grad.addColorStop(1, "rgba(4, 10, 8, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Construit une aile palmée sculptée (4 phalanges effilées + membrane festonnée terracotta + griffes d'or).
 */
function buildWingMesh(
  side: 1 | -1,
  profile: StageAnatomyProfile,
  boneMat: THREE.Material,
  membraneMat: THREE.Material,
  goldMat: THREE.Material
): { group: THREE.Group; feathers: THREE.Mesh[] } {
  const wing = new THREE.Group();
  const feathers: THREE.Mesh[] = [];
  const span = profile.wingSpan;
  const chord = profile.wingChord;

  // Bras principal effilé de l'aile
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.36 * span, 0.34 * chord, -0.06),
    new THREE.Vector3(side * 0.88 * span, 0.54 * chord, -0.14),
    new THREE.Vector3(side * 1.18 * span, 0.32 * chord, -0.06),
  ]);
  const armGeo = buildTaperedTubeGeometry(armCurve, 20, 0.048, 0.018, 10);
  const armMesh = new THREE.Mesh(armGeo, boneMat);
  armMesh.castShadow = true;
  wing.add(armMesh);

  // Griffe d'or au pli supérieur de l'aile (signature des 5 portraits DawJang)
  const thumbGeo = new THREE.ConeGeometry(0.036, 0.14, 10);
  const thumb = new THREE.Mesh(thumbGeo, goldMat);
  thumb.position.set(side * 0.87 * span, 0.59 * chord, -0.13);
  thumb.rotation.z = -side * 0.25;
  wing.add(thumb);

  // 4 phalanges rayonnantes effilées soutenant la membrane festonnée + micro-griffes d'or aux pointes
  const fingerTips: [number, number, number][] = [
    [side * 1.2 * span, 0.24 * chord, -0.06],
    [side * 1.08 * span, -0.12 * chord, -0.1],
    [side * 0.78 * span, -0.34 * chord, -0.12],
    [side * 0.42 * span, -0.32 * chord, -0.09],
  ];
  const wrist = new THREE.Vector3(side * 0.86 * span, 0.51 * chord, -0.13);

  for (let idx = 0; idx < fingerTips.length; idx++) {
    const [fx, fy, fz] = fingerTips[idx];
    const ribCurve = new THREE.CatmullRomCurve3([
      wrist,
      new THREE.Vector3(
        (wrist.x + fx) * 0.52,
        (wrist.y + fy) * 0.56,
        (wrist.z + fz) * 0.5 - 0.02
      ),
      new THREE.Vector3(fx, fy, fz),
    ]);
    const rib = new THREE.Mesh(
      buildTaperedTubeGeometry(ribCurve, 12, 0.024, 0.008, 8),
      boneMat
    );
    wing.add(rib);

    if (profile.wingSpan >= 1.0 || idx === 0) {
      const tipClaw = new THREE.Mesh(
        new THREE.ConeGeometry(0.018, 0.072, 8),
        goldMat
      );
      tipClaw.position.set(fx, fy, fz);
      tipClaw.rotation.z = -side * (1.2 + idx * 0.35);
      wing.add(tipClaw);
    }
  }

  // Membrane sculptée festonnée entre les 4 phalanges
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.02);
  shape.quadraticCurveTo(
    side * 0.38 * span,
    0.35 * chord,
    side * 0.86 * span,
    0.52 * chord
  );
  shape.quadraticCurveTo(
    side * 1.08 * span,
    0.42 * chord,
    side * 1.19 * span,
    0.24 * chord
  );
  shape.quadraticCurveTo(
    side * 1.06 * span,
    0.04 * chord,
    side * 1.07 * span,
    -0.12 * chord
  );
  shape.quadraticCurveTo(
    side * 0.9 * span,
    -0.16 * chord,
    side * 0.78 * span,
    -0.34 * chord
  );
  shape.quadraticCurveTo(
    side * 0.58 * span,
    -0.22 * chord,
    side * 0.42 * span,
    -0.32 * chord
  );
  shape.quadraticCurveTo(
    side * 0.2 * span,
    -0.16 * chord,
    0.02 * side,
    -0.18 * chord
  );
  shape.closePath();

  const memGeo = new THREE.ShapeGeometry(shape, 16);
  const memMesh = new THREE.Mesh(memGeo, membraneMat);
  memMesh.position.z = -0.11;
  memMesh.castShadow = true;
  wing.add(memMesh);

  // Plumes runiques d'or flottantes exclusives au Stade V
  if (profile.hasFloatingFeathers) {
    for (let i = 0; i < 3; i++) {
      const featherGeo = new THREE.OctahedronGeometry(0.064, 0);
      featherGeo.scale(0.38, 1.95, 0.18);
      const feather = new THREE.Mesh(featherGeo, goldMat);
      feather.position.set(
        side * (1.08 + i * 0.13) * span,
        (0.34 - i * 0.22) * chord,
        -0.06
      );
      feather.rotation.z = -side * (0.42 + i * 0.2);
      feather.userData.baseY = feather.position.y;
      wing.add(feather);
      feathers.push(feather);
    }
  }

  return { group: wing, feathers };
}

/**
 * Construit les cornes dorées effilées et annelées (stries de croissance réelles par stade).
 */
function buildHornPair(
  style: StageAnatomyProfile["hornStyle"],
  hornMat: THREE.Material,
  goldMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Crête frontale dorée (1 à 2 pointes douces au sommet du crâne comme sur les portraits)
  const crestSizes: Array<[number, number, number]> =
    style === "bud"
      ? [[0.048, 0.12, 0.0]]
      : [
          [0.052, 0.14, 0.02],
          [0.044, 0.12, -0.12],
        ];
  for (const [r, h, z] of crestSizes) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), hornMat);
    spike.scale.set(0.65, 1, 1.15);
    spike.position.set(0, 0.36, z);
    spike.rotation.x = -0.22;
    group.add(spike);
  }

  for (const side of [-1, 1] as const) {
    if (style === "bud") {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.17, 0.28, -0.02),
        new THREE.Vector3(side * 0.21, 0.38, -0.06),
        new THREE.Vector3(side * 0.22, 0.44, -0.08),
      ]);
      group.add(
        new THREE.Mesh(
          buildTaperedTubeGeometry(curve, 12, 0.064, 0.012, 10, 3, 0.05),
          hornMat
        )
      );
    } else if (style === "wyvern") {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.17, 0.27, -0.02),
        new THREE.Vector3(side * 0.25, 0.44, -0.1),
        new THREE.Vector3(side * 0.27, 0.59, -0.2),
      ]);
      group.add(
        new THREE.Mesh(
          buildTaperedTubeGeometry(curve, 18, 0.072, 0.01, 12, 6, 0.065),
          hornMat
        )
      );
    } else if (style === "scholar") {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.17, 0.27, -0.02),
        new THREE.Vector3(side * 0.27, 0.48, -0.11),
        new THREE.Vector3(side * 0.28, 0.67, -0.22),
      ]);
      group.add(
        new THREE.Mesh(
          buildTaperedTubeGeometry(curve, 20, 0.072, 0.01, 12, 7, 0.065),
          hornMat
        )
      );
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.062, 0.013, 8, 20),
        goldMat
      );
      band.position.set(side * 0.22, 0.39, -0.07);
      band.rotation.set(1.15, 0, side * 0.35);
      group.add(band);
    } else if (style === "imperial") {
      const mainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.17, 0.26, -0.02),
        new THREE.Vector3(side * 0.29, 0.49, -0.12),
        new THREE.Vector3(side * 0.31, 0.72, -0.24),
      ]);
      group.add(
        new THREE.Mesh(
          buildTaperedTubeGeometry(mainCurve, 22, 0.078, 0.01, 12, 8, 0.07),
          hornMat
        )
      );
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.072, 0.014, 10, 22),
        goldMat
      );
      collar.position.set(side * 0.2, 0.33, -0.05);
      collar.rotation.set(1.1, 0, side * 0.38);
      group.add(collar);
    } else {
      const mainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.18, 0.26, -0.02),
        new THREE.Vector3(side * 0.31, 0.5, -0.12),
        new THREE.Vector3(side * 0.34, 0.76, -0.22),
        new THREE.Vector3(side * 0.31, 0.86, -0.18),
      ]);
      group.add(
        new THREE.Mesh(
          buildTaperedTubeGeometry(mainCurve, 24, 0.078, 0.01, 12, 9, 0.07),
          hornMat
        )
      );
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.072, 0.015, 10, 22),
        goldMat
      );
      collar.position.set(side * 0.21, 0.34, -0.05);
      collar.rotation.set(1.1, 0, side * 0.4);
      group.add(collar);
    }
  }
  return group;
}

/**
 * Construit les oreilles / nageoires latérales expressives (palmées d'or sur Stades IV–V).
 */
function buildEarPair(
  style: StageAnatomyProfile["earStyle"],
  scaleMat: THREE.Material,
  goldWebMat: THREE.Material
): { left: THREE.Group; right: THREE.Group } {
  const makeEar = (side: -1 | 1) => {
    const ear = new THREE.Group();
    if (style === "tiny") {
      const nub = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 10), scaleMat);
      nub.scale.set(0.65, 1, 0.8);
      nub.rotation.z = -side * 1.15;
      ear.add(nub);
    } else if (style === "pointed") {
      const outer = new THREE.Mesh(
        new THREE.ConeGeometry(0.068, 0.22, 10),
        scaleMat
      );
      outer.scale.set(0.55, 1, 0.85);
      outer.rotation.z = -side * 1.05;
      ear.add(outer);
    } else {
      // Nageoire auriculaire palmée à 3 rayons (fidèle aux Stades IV & V)
      for (let i = 0; i < 3; i++) {
        const angle = -0.35 + i * 0.34;
        const len = 0.26 - i * 0.035;
        const spine = new THREE.Mesh(
          new THREE.ConeGeometry(0.028, len, 8),
          scaleMat
        );
        spine.position.set(
          side * Math.cos(angle) * len * 0.45,
          Math.sin(angle) * len * 0.45,
          -0.02
        );
        spine.rotation.z = -side * (Math.PI / 2 - angle);
        ear.add(spine);
      }
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0.06);
      finShape.lineTo(side * 0.24, 0.14);
      finShape.quadraticCurveTo(side * 0.18, 0.02, side * 0.22, -0.02);
      finShape.quadraticCurveTo(side * 0.15, -0.08, side * 0.18, -0.14);
      finShape.lineTo(0, -0.08);
      finShape.closePath();
      const finWeb = new THREE.Mesh(new THREE.ShapeGeometry(finShape), goldWebMat);
      finWeb.position.z = -0.03;
      ear.add(finWeb);
    }
    ear.position.set(side * 0.36, 0.11, -0.05);
    return ear;
  };
  return { left: makeEar(-1), right: makeEar(1) };
}

export class DragonSculpt3DRig {
  public readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly neckGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly jawGroup = new THREE.Group();
  private readonly leftEyePivot = new THREE.Group();
  private readonly rightEyePivot = new THREE.Group();
  private readonly leftUpperLid: THREE.Mesh;
  private readonly rightUpperLid: THREE.Mesh;
  private readonly leftLowerLid: THREE.Mesh;
  private readonly rightLowerLid: THREE.Mesh;
  private readonly leftBrow: THREE.Mesh;
  private readonly rightBrow: THREE.Mesh;
  private readonly leftEar: THREE.Group;
  private readonly rightEar: THREE.Group;
  private readonly leftCheekGlow: THREE.Mesh;
  private readonly rightCheekGlow: THREE.Mesh;
  private readonly leftWingGroup: THREE.Group;
  private readonly rightWingGroup: THREE.Group;
  private readonly floatingFeathers: THREE.Mesh[] = [];
  private readonly tailSegments: THREE.Group[] = [];
  private readonly equipmentNodes: Record<DragonEquipmentSlotId, THREE.Group>;
  private readonly forgeOrbGroup = new THREE.Group();
  private readonly forgeOrbCore: THREE.Mesh;
  private readonly forgeOrbRing: THREE.Mesh;
  private readonly ascensionGroup = new THREE.Group();
  private readonly celestialAstrolabeGroup: THREE.Group | null = null;
  private readonly xpRingSegments: THREE.Mesh[] = [];
  private readonly contactShadow: THREE.Mesh;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparkData: Array<{
    angle: number;
    radius: number;
    speed: number;
    phase: number;
    yOffset: number;
  }> = [];

  private readonly stage: DragonStageNumber;
  private readonly isLockedPreview: boolean;
  private readonly profile: StageAnatomyProfile;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly gemMaterial: THREE.MeshPhysicalMaterial;
  private readonly haloMaterial: THREE.MeshStandardMaterial;
  private readonly xpLitMaterial: THREE.MeshBasicMaterial;
  private readonly xpUnlitMaterial: THREE.MeshBasicMaterial;
  private readonly cheekMaterial: THREE.MeshBasicMaterial;
  private readonly forgeOrbMaterial: THREE.MeshStandardMaterial;
  private currentXpProgress = 0;

  // État d'animation amorti (zéro saccade)
  private currentLookX = 0;
  private currentLookY = 0;
  private currentHeadPitch = 0;
  private currentHeadYaw = 0;
  private currentHeadRoll = 0;
  private currentWingSpread = 0;
  private currentJawOpen = 0;
  private currentBodyY = 0;
  private currentBodyYaw = 0;
  private currentBodyPitch = 0;
  private currentHappySquint = 0;
  private nextBlinkAt = 2.6;
  private blinkProgress = 0;
  private isBlinking = false;

  constructor(options: DragonRigOptions) {
    this.stage = options.stage;
    this.isLockedPreview = options.locked;
    this.profile = STAGE_PROFILES[options.stage];
    const aura = getAuraFinishSpec(options.auraFinish);

    // 1. Textures PBR haute définition (albedo sRGB + normal maps tangentes Sobel + roughness maps)
    const scaleSet = createSculptedScaleTextureSet(
      this.profile.scaleHex,
      this.profile.scaleSecondaryHex,
      this.profile.scaleHighlightHex,
      options.maxAnisotropy
    );
    const bellySet = createSculptedBellyTextureSet(
      this.profile.bellyHex,
      options.maxAnisotropy
    );
    const hornSet = createRibbedHornTextureSet(
      this.profile.hornBaseHex,
      this.profile.hornTipHex,
      options.maxAnisotropy
    );
    const eyeTex = createExpressiveEyeballTexture(
      this.profile.irisDeepHex,
      this.profile.irisGlowHex,
      options.maxAnisotropy
    );
    const scarfTex = createAcademicScarfTexture(options.maxAnisotropy);
    const shadowTex = createContactShadowTexture();
    this.disposables.push(
      scaleSet.map,
      scaleSet.normalMap,
      scaleSet.roughnessMap,
      bellySet.map,
      bellySet.normalMap,
      hornSet.map,
      hornSet.normalMap,
      eyeTex,
      scarfTex,
      shadowTex
    );

    // Matériau principal d'écailles : finition résine d'atelier satinée + normal map + Fresnel velours
    const scaleMat = new THREE.MeshPhysicalMaterial({
      color: options.locked ? "#E5ECE8" : "#FFFFFF",
      map: scaleSet.map,
      normalMap: scaleSet.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.78,
      roughnessMap: scaleSet.roughnessMap,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
      sheen: 0.32,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(this.profile.scaleHighlightHex),
    });
    applySculptRimSheen(scaleMat, this.profile.rimSheenHex, options.locked ? 0.12 : 0.24);

    const secondaryScaleMat = new THREE.MeshPhysicalMaterial({
      color: this.profile.scaleSecondaryHex,
      normalMap: scaleSet.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.52,
      metalness: 0.08,
      clearcoat: 0.12,
    });

    const muzzleMat = new THREE.MeshStandardMaterial({
      color: this.profile.bellyHex,
      roughness: 0.68,
      metalness: 0.01,
    });

    const bellyMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      map: bellySet.map,
      normalMap: bellySet.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.72,
      metalness: 0.01,
    });

    const hornMat = new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      map: hornSet.map,
      normalMap: hornSet.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.34,
      metalness: 0.14,
    });

    const goldMat = new THREE.MeshPhysicalMaterial({
      color: this.profile.accentMetalHex,
      roughness: 0.2,
      metalness: 0.9,
      clearcoat: 0.45,
      anisotropy: 0.65,
    });

    const membraneMat = new THREE.MeshPhysicalMaterial({
      color: this.profile.membraneHex,
      emissive: new THREE.Color(this.profile.membraneHex),
      emissiveIntensity: options.locked ? 0.05 : 0.14,
      roughness: 0.52,
      metalness: 0.02,
      sheen: 0.45,
      sheenColor: new THREE.Color("#FDE68A"),
      side: THREE.DoubleSide,
    });

    const earWebMat = new THREE.MeshPhysicalMaterial({
      color: "#F7C348",
      emissive: new THREE.Color("#D97706"),
      emissiveIntensity: 0.1,
      roughness: 0.42,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    const eyeballMat = new THREE.MeshPhysicalMaterial({
      color: "#FFFFFF",
      map: eyeTex,
      roughness: 0.04,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    });

    const lashRimMat = new THREE.MeshStandardMaterial({
      color: "#0C261D",
      roughness: 0.45,
      metalness: 0.05,
    });

    const mouthInnerMat = new THREE.MeshStandardMaterial({
      color: "#221318",
      roughness: 0.85,
      metalness: 0.0,
    });

    const tongueMat = new THREE.MeshStandardMaterial({
      color: "#EC757A",
      roughness: 0.5,
      metalness: 0.0,
    });

    const fangMat = new THREE.MeshStandardMaterial({
      color: "#FFFDF6",
      roughness: 0.22,
      metalness: 0.0,
    });

    const lensMat = new THREE.MeshPhysicalMaterial({
      color: "#FFFBEB",
      roughness: 0.04,
      metalness: 0.02,
      transparent: true,
      opacity: 0.22,
      clearcoat: 1.0,
      depthWrite: false,
    });

    const scarfMat = new THREE.MeshPhysicalMaterial({
      color: "#FFFFFF",
      map: scarfTex,
      roughness: 0.84,
      metalness: 0.0,
      sheen: 0.65,
      sheenColor: new THREE.Color("#FDE68A"),
    });

    const royalVelvetMat = new THREE.MeshPhysicalMaterial({
      color: "#A92228",
      roughness: 0.86,
      metalness: 0.02,
      sheen: 0.85,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color("#F59E0B"),
      side: THREE.DoubleSide,
    });

    const plinthMat = new THREE.MeshStandardMaterial({
      color: "#151D19",
      roughness: 0.62,
      metalness: 0.18,
    });

    this.gemMaterial = new THREE.MeshPhysicalMaterial({
      color: aura.gemHex,
      emissive: new THREE.Color(aura.gemHex),
      emissiveIntensity: options.locked ? 0.3 : 0.72,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      transmission: options.isSoftwareGl ? 0 : 0.35,
      ior: 1.8,
      thickness: 0.6,
    });

    this.haloMaterial = new THREE.MeshStandardMaterial({
      color: "#FDE68A",
      emissive: new THREE.Color(aura.rimHex),
      emissiveIntensity: options.locked ? 0.24 : 0.55,
      roughness: 0.18,
      metalness: 0.88,
    });

    this.forgeOrbMaterial = new THREE.MeshStandardMaterial({
      color: aura.gemHex,
      emissive: new THREE.Color(aura.rimHex),
      emissiveIntensity: 1.15,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
    });

    this.xpLitMaterial = new THREE.MeshBasicMaterial({
      color: this.profile.pedestalAccentHex,
      transparent: true,
      opacity: options.locked ? 0.35 : 0.92,
      depthWrite: false,
    });

    this.xpUnlitMaterial = new THREE.MeshBasicMaterial({
      color: "#2C3B34",
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    this.cheekMaterial = new THREE.MeshBasicMaterial({
      color: "#F1846E",
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    this.disposables.push(
      scaleMat,
      secondaryScaleMat,
      muzzleMat,
      bellyMat,
      hornMat,
      goldMat,
      membraneMat,
      earWebMat,
      eyeballMat,
      lashRimMat,
      mouthInnerMat,
      tongueMat,
      fangMat,
      lensMat,
      scarfMat,
      royalVelvetMat,
      plinthMat,
      this.gemMaterial,
      this.haloMaterial,
      this.forgeOrbMaterial,
      this.xpLitMaterial,
      this.xpUnlitMaterial,
      this.cheekMaterial
    );

    // 2. Socle muséal en basalte mat & laiton brossé (zéro néon plat) + ombre de contact
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 2.55),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.68,
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.004;
    this.root.add(this.contactShadow);

    const plinthRadius = this.stage >= 4 ? 1.06 : 0.94;
    const plinthPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(plinthRadius + 0.08, 0.0),
      new THREE.Vector2(plinthRadius + 0.05, 0.048),
      new THREE.Vector2(plinthRadius - 0.04, 0.068),
      new THREE.Vector2(0.01, 0.068),
    ];
    const plinthMesh = new THREE.Mesh(
      new THREE.LatheGeometry(plinthPts, 48),
      plinthMat
    );
    plinthMesh.receiveShadow = true;
    this.root.add(plinthMesh);

    const brassTrimRing = new THREE.Mesh(
      new THREE.TorusGeometry(plinthRadius - 0.02, 0.012, 10, 56),
      goldMat
    );
    brassTrimRing.rotation.x = Math.PI / 2;
    brassTrimRing.position.y = 0.066;
    this.root.add(brassTrimRing);

    // Anneau XP à 24 graduations serties autour du chanfrein du socle
    const xpSegmentCount = 24;
    const xpRadius = plinthRadius + 0.02;
    const xpSegGeo = new THREE.BoxGeometry(0.092, 0.014, 0.036);
    this.disposables.push(xpSegGeo);
    for (let i = 0; i < xpSegmentCount; i++) {
      const angle = (i / xpSegmentCount) * Math.PI * 2 - Math.PI / 2;
      const seg = new THREE.Mesh(xpSegGeo, this.xpUnlitMaterial);
      seg.position.set(
        Math.cos(angle) * xpRadius,
        0.058,
        Math.sin(angle) * xpRadius
      );
      seg.rotation.y = -angle + Math.PI / 2;
      this.xpRingSegments.push(seg);
      this.root.add(seg);
    }

    // 3. Corps principal posé sur le socle (y = 0.065)
    this.bodyGroup.position.y = 0.065;
    this.root.add(this.bodyGroup);
    this.bodyGroup.add(this.torsoGroup);

    // Coquille d'œuf en céramique ivoire à chevrons terracotta (exclusive au Stade I)
    if (this.profile.inEggshell) {
      const eggTex = createEggshellCanvasTexture(options.maxAnisotropy);
      const eggMat = new THREE.MeshPhysicalMaterial({
        color: "#FFFFFF",
        map: eggTex,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.22,
        clearcoatRoughness: 0.35,
        side: THREE.DoubleSide,
      });
      this.disposables.push(eggTex, eggMat);

      const eggMesh = new THREE.Mesh(buildCrackedEggshellGeometry(), eggMat);
      eggMesh.position.y = -0.04;
      eggMesh.castShadow = true;
      eggMesh.receiveShadow = true;
      this.torsoGroup.add(eggMesh);

      // Petits éclats de coquille posés sur le socle
      const shardPositions: Array<[number, number, number, number]> = [
        [-0.72, 0.02, 0.38, 0.4],
        [0.74, 0.02, 0.34, -0.5],
        [0.54, 0.02, 0.62, 1.1],
      ];
      for (const [sx, sy, sz, rot] of shardPositions) {
        const shard = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.04, 4),
          muzzleMat
        );
        shard.scale.set(1.2, 0.4, 0.85);
        shard.position.set(sx, sy, sz);
        shard.rotation.y = rot;
        this.torsoGroup.add(shard);
      }
    }

    // Torse piriforme organique sculpté (LatheGeometry fluide)
    const torsoPts = [
      new THREE.Vector2(0.01, 0.05),
      new THREE.Vector2(0.38, 0.12),
      new THREE.Vector2(0.55, 0.34),
      new THREE.Vector2(0.54, 0.62),
      new THREE.Vector2(0.43, 0.88),
      new THREE.Vector2(0.31, 1.08),
      new THREE.Vector2(0.18, 1.18),
      new THREE.Vector2(0.01, 1.22),
    ];
    const torsoMesh = new THREE.Mesh(
      new THREE.LatheGeometry(torsoPts, 32),
      scaleMat
    );
    torsoMesh.scale.set(...this.profile.bodyScale);
    torsoMesh.position.y = this.profile.inEggshell ? 0.16 : 0.0;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.torsoGroup.add(torsoMesh);

    const torsoBaseY = this.profile.inEggshell ? 0.16 : 0.0;

    // Plaques ventrales crème striées épousant le poitrail
    const bellyGeo = new THREE.SphereGeometry(0.46, 26, 22);
    bellyGeo.scale(0.84, 1.16, 0.62);
    const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
    bellyMesh.position.set(
      0,
      torsoBaseY + 0.56 * this.profile.bodyScale[1],
      0.24 * this.profile.bodyScale[2]
    );
    this.torsoGroup.add(bellyMesh);

    // Crête dorsale dorée le long du dos (fidèle aux portraits)
    for (let i = 0; i < 4; i++) {
      const spineH = 0.11 + i * 0.018;
      const spine = new THREE.Mesh(
        new THREE.ConeGeometry(0.048, spineH, 8),
        hornMat
      );
      spine.scale.set(0.6, 1, 1.1);
      spine.position.set(
        0,
        torsoBaseY + (0.28 + i * 0.22) * this.profile.bodyScale[1],
        -(0.46 - i * 0.03) * this.profile.bodyScale[2]
      );
      spine.rotation.x = -1.25;
      this.torsoGroup.add(spine);
    }

    // Camail impérial en velours cramoisi brodé d'or (Stades IV & V)
    if (this.profile.hasImperialMantle) {
      const mantleGroup = new THREE.Group();
      mantleGroup.position.set(
        0,
        torsoBaseY + 0.96 * this.profile.bodyScale[1],
        0.02
      );

      // Collerette évasée cramoisie
      const collarPts = [
        new THREE.Vector2(0.56, -0.22),
        new THREE.Vector2(0.46, -0.04),
        new THREE.Vector2(0.32, 0.08),
        new THREE.Vector2(0.3, 0.16),
      ];
      const collar = new THREE.Mesh(
        new THREE.LatheGeometry(collarPts, 32),
        royalVelvetMat
      );
      collar.scale.set(1.06, 1, 0.96);
      mantleGroup.add(collar);

      // Liséré d'or martelé en bas et en haut du camail
      const hemGold = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.018, 10, 36),
        goldMat
      );
      hemGold.rotation.x = Math.PI / 2;
      hemGold.position.y = -0.21;
      hemGold.scale.set(1.06, 0.96, 1);
      mantleGroup.add(hemGold);

      const topGold = new THREE.Mesh(
        new THREE.TorusGeometry(0.31, 0.014, 10, 32),
        goldMat
      );
      topGold.rotation.x = Math.PI / 2;
      topGold.position.y = 0.15;
      mantleGroup.add(topGold);

      // Fermoir losange doré au centre de la poitrine
      const clasp = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.085, 0),
        goldMat
      );
      clasp.scale.set(0.85, 1.25, 0.45);
      clasp.position.set(0, -0.09, 0.47);
      mantleGroup.add(clasp);

      this.torsoGroup.add(mantleGroup);
    }

    // Cape royale flottante cramoisie & doublure or (exclusive au Stade V)
    if (this.profile.hasRoyalCape) {
      const capeShape = new THREE.Shape();
      capeShape.moveTo(-0.4, 0.98);
      capeShape.quadraticCurveTo(0, 1.06, 0.4, 0.98);
      capeShape.quadraticCurveTo(0.68, 0.45, 0.72, -0.06);
      capeShape.quadraticCurveTo(0, -0.18, -0.72, -0.06);
      capeShape.quadraticCurveTo(-0.68, 0.45, -0.4, 0.98);
      const capeGeo = new THREE.ShapeGeometry(capeShape, 18);
      // Courbe douce de la cape autour du dos
      const pos = capeGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const bend = -0.34 - (1 - y) * 0.24 + Math.cos(x * 2.1) * 0.12;
        pos.setZ(i, bend);
      }
      capeGeo.computeVertexNormals();
      const capeMesh = new THREE.Mesh(capeGeo, royalVelvetMat);
      capeMesh.position.y = torsoBaseY + 0.08;
      capeMesh.castShadow = true;
      this.torsoGroup.add(capeMesh);
    }

    // Hanches, pattes robustes et bras expressifs à 3 griffes d'or
    for (const side of [-1, 1] as const) {
      if (!this.profile.inEggshell) {
        const haunch = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 18, 16),
          scaleMat
        );
        haunch.scale.set(0.88, 1.04, 1.02);
        haunch.position.set(
          side * 0.37 * this.profile.bodyScale[0],
          0.27,
          0.06
        );
        haunch.castShadow = true;
        this.torsoGroup.add(haunch);

        const foot = new THREE.Mesh(
          new THREE.SphereGeometry(0.175, 16, 14),
          scaleMat
        );
        foot.scale.set(1.02, 0.56, 1.32);
        foot.position.set(side * 0.38 * this.profile.bodyScale[0], 0.09, 0.22);
        foot.castShadow = true;
        this.torsoGroup.add(foot);

        // 3 griffes dorées nettes sur chaque pied
        for (const toeOffset of [-0.075, 0, 0.075]) {
          const claw = new THREE.Mesh(
            new THREE.ConeGeometry(0.028, 0.095, 8),
            hornMat
          );
          claw.position.set(
            side * 0.38 * this.profile.bodyScale[0] + toeOffset,
            0.055,
            0.42 - Math.abs(toeOffset) * 0.3
          );
          claw.rotation.x = Math.PI / 2 - 0.14;
          this.torsoGroup.add(claw);
        }
      }

      // Bras accueillants (ouverts en joie dans l'œuf au Stade I, posés naturellement aux Stades II–V)
      const armCurve = this.profile.inEggshell
        ? new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.32, torsoBaseY + 0.64, 0.14),
            new THREE.Vector3(side * 0.52, torsoBaseY + 0.72, 0.26),
            new THREE.Vector3(side * 0.64, torsoBaseY + 0.82, 0.34),
          ])
        : new THREE.CatmullRomCurve3([
            new THREE.Vector3(
              side * 0.34 * this.profile.bodyScale[0],
              torsoBaseY + 0.82 * this.profile.bodyScale[1],
              0.15
            ),
            new THREE.Vector3(
              side * 0.46 * this.profile.bodyScale[0],
              torsoBaseY + 0.6 * this.profile.bodyScale[1],
              0.32
            ),
            new THREE.Vector3(
              side * 0.34 * this.profile.bodyScale[0],
              torsoBaseY + 0.48 * this.profile.bodyScale[1],
              0.45
            ),
          ]);
      const arm = new THREE.Mesh(
        buildTaperedTubeGeometry(armCurve, 14, 0.085, 0.064, 10),
        scaleMat
      );
      arm.castShadow = true;
      this.torsoGroup.add(arm);

      const handPos = armCurve.getPointAt(1);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), scaleMat);
      paw.scale.set(1.0, 0.78, 1.1);
      paw.position.copy(handPos);
      this.torsoGroup.add(paw);

      // 3 petits doigts griffus sur chaque main
      for (const fIdx of [-1, 0, 1]) {
        const finger = new THREE.Mesh(
          new THREE.ConeGeometry(0.018, 0.065, 8),
          this.profile.inEggshell ? scaleMat : hornMat
        );
        finger.position.set(
          handPos.x + side * 0.03 + fIdx * 0.032,
          handPos.y + (this.profile.inEggshell ? 0.04 : -0.02),
          handPos.z + 0.065
        );
        finger.rotation.x = this.profile.inEggshell ? 0.35 : Math.PI / 2 - 0.1;
        finger.rotation.z = -fIdx * 0.25;
        this.torsoGroup.add(finger);
      }
    }

    // Orbe de Forge académique (apparaît devant le buste en mode `forging`)
    this.forgeOrbCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.105, 1),
      this.forgeOrbMaterial
    );
    this.forgeOrbRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.014, 8, 28),
      goldMat
    );
    this.forgeOrbGroup.add(this.forgeOrbCore, this.forgeOrbRing);
    this.forgeOrbGroup.position.set(
      0,
      torsoBaseY + 0.56 * this.profile.bodyScale[1],
      0.7
    );
    this.forgeOrbGroup.visible = false;
    this.torsoGroup.add(this.forgeOrbGroup);

    // 4. Cou articulé & Tête sculptée expressive (fidèle au caractère chaleureux DawJang)
    const neckBaseY = torsoBaseY + 1.02 * this.profile.bodyScale[1];
    this.neckGroup.position.set(0, neckBaseY, 0.04);
    this.torsoGroup.add(this.neckGroup);

    const neckH = 0.3 * this.profile.neckLength;
    const neckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.25, neckH + 0.14, 20),
      scaleMat
    );
    neckMesh.position.set(0, neckH * 0.45, 0.02);
    neckMesh.castShadow = true;
    this.neckGroup.add(neckMesh);

    const throat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.21, neckH + 0.1, 16),
      muzzleMat
    );
    throat.position.set(0, neckH * 0.45, 0.1);
    this.neckGroup.add(throat);

    this.headGroup.position.set(0, neckH + 0.26, 0.06);
    this.headGroup.scale.setScalar(this.profile.headScale);
    this.neckGroup.add(this.headGroup);

    // Crâne piriforme sculpté (plus doux aux joues, dôme propre — zéro boule basique)
    const headPts = [
      new THREE.Vector2(0.01, -0.34),
      new THREE.Vector2(0.28, -0.31),
      new THREE.Vector2(0.41, -0.18),
      new THREE.Vector2(0.43, -0.02),
      new THREE.Vector2(0.39, 0.18),
      new THREE.Vector2(0.31, 0.32),
      new THREE.Vector2(0.17, 0.39),
      new THREE.Vector2(0.01, 0.41),
    ];
    const cranium = new THREE.Mesh(
      new THREE.LatheGeometry(headPts, 34),
      scaleMat
    );
    cranium.scale.set(1.04, 0.98, 0.98);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    // Bas de visage & museau crème ivoire intégré (signature immédiate des 5 portraits DawJang)
    const lowerFace = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 26, 20),
      muzzleMat
    );
    lowerFace.scale.set(1.14, 0.66, 0.98);
    lowerFace.position.set(0, -0.16, 0.14);
    this.headGroup.add(lowerFace);

    const upperMuzzle = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 24, 18),
      muzzleMat
    );
    upperMuzzle.scale.set(1.26, 0.68, 0.88);
    upperMuzzle.position.set(0, -0.1, 0.34);
    upperMuzzle.castShadow = true;
    this.headGroup.add(upperMuzzle);

    // Narines délicates sculptées sur le museau crème
    for (const side of [-1, 1] as const) {
      const nostril = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 10, 8),
        lashRimMat
      );
      nostril.scale.set(1.1, 0.72, 0.65);
      nostril.position.set(side * 0.088, -0.055, 0.515);
      this.headGroup.add(nostril);
    }

    // Sourire sculpté chaleureux + petite bouche ouverte articulée (crocs ivoire + langue rose)
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, -0.145, 0.39),
      new THREE.Vector3(-0.11, -0.185, 0.49),
      new THREE.Vector3(0, -0.195, 0.525),
      new THREE.Vector3(0.11, -0.185, 0.49),
      new THREE.Vector3(0.22, -0.145, 0.39),
    ]);
    const smileLine = new THREE.Mesh(
      buildTaperedTubeGeometry(smileCurve, 20, 0.011, 0.011, 8),
      lashRimMat
    );
    this.headGroup.add(smileLine);

    // Cavité buccale souriante, crocs miniatures et langue rose
    this.jawGroup.position.set(0, -0.18, 0.24);
    const mouthBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 16, 12),
      mouthInnerMat
    );
    mouthBack.scale.set(1.18, 0.62, 0.52);
    mouthBack.position.set(0, -0.035, 0.2);
    this.jawGroup.add(mouthBack);

    const tongue = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 14, 10),
      tongueMat
    );
    tongue.scale.set(1.15, 0.44, 0.85);
    tongue.position.set(0, -0.075, 0.235);
    this.jawGroup.add(tongue);

    const chin = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 18, 14),
      muzzleMat
    );
    chin.scale.set(1.12, 0.48, 0.96);
    chin.position.set(0, -0.095, 0.14);
    this.jawGroup.add(chin);
    this.headGroup.add(this.jawGroup);

    // Deux minuscules crocs ivoire aux coins du sourire (détail iconique DawJang)
    for (const side of [-1, 1] as const) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.038, 8), fangMat);
      fang.position.set(side * 0.12, -0.195, 0.475);
      fang.rotation.x = Math.PI;
      this.headGroup.add(fang);
    }

    // Joues corail douces (toujours présentes avec chaleur, s'intensifient en joie)
    const cheekGlowGeo = new THREE.SphereGeometry(0.072, 14, 12);
    cheekGlowGeo.scale(1.38, 0.62, 0.35);
    this.leftCheekGlow = new THREE.Mesh(cheekGlowGeo, this.cheekMaterial);
    this.leftCheekGlow.position.set(-0.29, -0.115, 0.34);
    this.leftCheekGlow.rotation.y = -0.35;
    this.rightCheekGlow = new THREE.Mesh(cheekGlowGeo, this.cheekMaterial);
    this.rightCheekGlow.position.set(0.29, -0.115, 0.34);
    this.rightCheekGlow.rotation.y = 0.35;
    this.headGroup.add(this.leftCheekGlow, this.rightCheekGlow);

    // Grands yeux sphériques expressifs haute définition (1024×512) + contour cils + paupières
    const buildEye = (side: -1 | 1, pivot: THREE.Group) => {
      const socket = new THREE.Group();
      socket.position.set(side * 0.19, 0.065, 0.275);
      socket.rotation.y = side * 0.2;
      this.headGroup.add(socket);

      pivot.position.set(0, 0, 0);
      socket.add(pivot);

      const eyeball = new THREE.Mesh(
        new THREE.SphereGeometry(0.148, 30, 24),
        eyeballMat
      );
      eyeball.scale.set(0.96, 1.06, 0.96);
      // u=0.5 pointe vers -X par défaut ; +PI/2 l'oriente exactement vers +Z
      eyeball.rotation.y = Math.PI / 2;
      pivot.add(eyeball);

      // Contour de cils sculpté net qui encadre le regard comme une sculpture de studio
      const lashArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.142, 0.015, 8, 28, Math.PI * 1.15),
        lashRimMat
      );
      lashArc.position.set(0, 0.015, 0.055);
      lashArc.rotation.z = -0.08;
      socket.add(lashArc);

      // Paupière supérieure articulée
      const upperLidGeo = new THREE.SphereGeometry(
        0.156,
        22,
        14,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.54
      );
      upperLidGeo.scale(0.98, 1.06, 0.98);
      const upperLid = new THREE.Mesh(upperLidGeo, scaleMat);
      upperLid.rotation.x = -0.74;
      socket.add(upperLid);

      // Paupière inférieure (sourire Duchenne chaleureux)
      const lowerLidGeo = new THREE.SphereGeometry(
        0.154,
        20,
        12,
        0,
        Math.PI * 2,
        Math.PI * 0.64,
        Math.PI * 0.36
      );
      lowerLidGeo.scale(0.98, 1.06, 0.98);
      const lowerLid = new THREE.Mesh(lowerLidGeo, muzzleMat);
      lowerLid.rotation.x = 0.38;
      socket.add(lowerLid);

      // Sourcil expressif (doré sur Stades III–V, émeraude profond sur Stades I–II)
      const browGeo = new THREE.CapsuleGeometry(0.024, 0.115, 6, 12);
      const brow = new THREE.Mesh(
        browGeo,
        this.stage >= 3 ? hornMat : secondaryScaleMat
      );
      brow.position.set(0, 0.175, 0.075);
      brow.rotation.z = Math.PI / 2 - side * 0.14;
      socket.add(brow);

      return { upperLid, lowerLid, brow };
    };

    const leftEye = buildEye(-1, this.leftEyePivot);
    const rightEye = buildEye(1, this.rightEyePivot);
    this.leftUpperLid = leftEye.upperLid;
    this.rightUpperLid = rightEye.upperLid;
    this.leftLowerLid = leftEye.lowerLid;
    this.rightLowerLid = rightEye.lowerLid;
    this.leftBrow = leftEye.brow;
    this.rightBrow = rightEye.brow;

    // Lunettes académiques en laiton brossé (Stade III — Dragon Érudit)
    if (this.profile.hasSpectacles) {
      const specsGroup = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(0.148, 0.013, 10, 32),
          goldMat
        );
        rim.position.set(side * 0.2, 0.065, 0.43);
        rim.rotation.y = side * 0.18;
        specsGroup.add(rim);

        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(0.14, 26),
          lensMat
        );
        lens.position.set(side * 0.2, 0.065, 0.43);
        lens.rotation.y = side * 0.18;
        specsGroup.add(lens);
      }
      const bridge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8),
        goldMat
      );
      bridge.rotation.z = Math.PI / 2;
      bridge.position.set(0, 0.085, 0.455);
      specsGroup.add(bridge);
      this.headGroup.add(specsGroup);
    }

    // Oreilles expressives (palmées d'or sur Stades IV–V)
    const ears = buildEarPair(this.profile.earStyle, scaleMat, earWebMat);
    this.leftEar = ears.left;
    this.rightEar = ears.right;
    this.headGroup.add(this.leftEar, this.rightEar);

    // Cornes dorées effilées & annelées par stade
    this.headGroup.add(buildHornPair(this.profile.hornStyle, hornMat, goldMat));

    // Astrolabe céleste gravé derrière la tête (exclusif au Stade V — fidèle à dragon-stage-5.png)
    if (this.profile.hasCelestialAstrolabe) {
      const astro = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.TorusGeometry(0.86, 0.015, 10, 64),
        this.haloMaterial
      );
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.01, 8, 56),
        goldMat
      );
      astro.add(outer, inner);

      // 4 étoiles cardinales à 4 branches gravées sur l'astrolabe
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.062, 0),
          this.haloMaterial
        );
        star.scale.set(0.75, 1.35, 0.35);
        star.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0);
        star.rotation.z = a;
        astro.add(star);
      }

      const subOrbit = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.009, 8, 28),
        goldMat
      );
      subOrbit.position.set(-0.56, 0.42, 0.01);
      astro.add(subOrbit);

      astro.position.set(0, torsoBaseY + 1.48 * this.profile.bodyScale[1], -0.42);
      this.torsoGroup.add(astro);
      this.celestialAstrolabeGroup = astro;
    }

    // 5. Ailes articulées palmées balayées vers l'arrière
    const leftWingBuilt = buildWingMesh(
      -1,
      this.profile,
      secondaryScaleMat,
      membraneMat,
      goldMat
    );
    this.leftWingGroup = leftWingBuilt.group;
    this.floatingFeathers.push(...leftWingBuilt.feathers);
    this.leftWingGroup.position.set(
      -0.34 * this.profile.bodyScale[0],
      torsoBaseY + 0.84 * this.profile.bodyScale[1],
      -0.18 * this.profile.bodyScale[2]
    );
    this.torsoGroup.add(this.leftWingGroup);

    const rightWingBuilt = buildWingMesh(
      1,
      this.profile,
      secondaryScaleMat,
      membraneMat,
      goldMat
    );
    this.rightWingGroup = rightWingBuilt.group;
    this.floatingFeathers.push(...rightWingBuilt.feathers);
    this.rightWingGroup.position.set(
      0.34 * this.profile.bodyScale[0],
      torsoBaseY + 0.84 * this.profile.bodyScale[1],
      -0.18 * this.profile.bodyScale[2]
    );
    this.torsoGroup.add(this.rightWingGroup);

    // 6. Queue segmentée effilée avec crêtes dorées (courbée sur le flanc droit, visible de face)
    let parentTail: THREE.Object3D = this.torsoGroup;
    const baseTailYaws = [0.46, 0.36, 0.32, 0.28, 0.24];
    const segCount = this.profile.inEggshell ? 3 : 5;
    for (let i = 0; i < segCount; i++) {
      const seg = new THREE.Group();
      if (i === 0) {
        seg.position.set(
          0.08,
          torsoBaseY + 0.24,
          -0.4 * this.profile.bodyScale[2]
        );
      } else {
        seg.position.set(0, 0.02, -0.22);
      }
      seg.userData.baseYaw = baseTailYaws[i] ?? 0.24;
      const r0 = Math.max(0.04, 0.165 - i * 0.028);
      const r1 = Math.max(0.024, r0 - 0.026);
      const piece = new THREE.Mesh(
        new THREE.CylinderGeometry(r1, r0, 0.24, 14),
        scaleMat
      );
      piece.rotation.x = -Math.PI / 2;
      piece.position.set(0, 0, -0.11);
      piece.castShadow = true;
      seg.add(piece);

      // Petit pic dorsal doré sur chaque segment de queue
      const tailSpine = new THREE.Mesh(
        new THREE.ConeGeometry(0.032, 0.085, 8),
        hornMat
      );
      tailSpine.position.set(0, r0 * 0.85, -0.11);
      tailSpine.rotation.x = -0.35;
      seg.add(tailSpine);

      if (i === segCount - 1) {
        const tipGeo = new THREE.ConeGeometry(0.095, 0.24, 6);
        tipGeo.scale(1.15, 1.0, 0.48);
        const tip = new THREE.Mesh(tipGeo, hornMat);
        tip.rotation.x = -Math.PI / 2 + 0.2;
        tip.position.set(0, 0.03, -0.27);
        seg.add(tip);
      }

      parentTail.add(seg);
      this.tailSegments.push(seg);
      parentTail = seg;
    }

    // 7. Les 4 Équipements 3D réels (activables/désactivables en direct depuis le Nid)
    const gemGroup = new THREE.Group();
    const gemBezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.024, 10, 24),
      goldMat
    );
    const gemCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.112, 0),
      this.gemMaterial
    );
    gemCrystal.scale.set(0.88, 1.22, 0.62);
    gemGroup.add(gemBezel, gemCrystal);
    gemGroup.position.set(
      0,
      torsoBaseY + 0.78 * this.profile.bodyScale[1],
      0.47 * this.profile.bodyScale[2]
    );
    this.torsoGroup.add(gemGroup);

    const scarfGroup = new THREE.Group();
    const scarfCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.285, 0.082, 14, 32),
      scarfMat
    );
    scarfCollar.rotation.x = Math.PI / 2 + 0.14;
    scarfCollar.position.set(0, 0.04, 0.04);
    scarfGroup.add(scarfCollar);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.01, 0.19),
      new THREE.Vector3(-0.27, -0.2, 0.26),
      new THREE.Vector3(-0.23, -0.44, 0.21),
    ]);
    const scarfTail = new THREE.Mesh(
      buildTaperedTubeGeometry(tailCurve, 14, 0.068, 0.058, 10),
      scarfMat
    );
    scarfTail.scale.set(1.25, 1, 0.42);
    scarfGroup.add(scarfTail);
    this.neckGroup.add(scarfGroup);

    const crownGroup = new THREE.Group();
    const crownBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.168, 0.026, 10, 28),
      goldMat
    );
    crownBand.rotation.x = Math.PI / 2;
    crownGroup.add(crownBand);
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const isCenter = i === 0;
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(
          isCenter ? 0.042 : 0.03,
          isCenter ? 0.165 : 0.115,
          6
        ),
        goldMat
      );
      spire.position.set(
        Math.cos(angle) * 0.165,
        isCenter ? 0.085 : 0.058,
        Math.sin(angle) * 0.165
      );
      crownGroup.add(spire);
    }
    const crownGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.038, 0),
      this.gemMaterial
    );
    crownGem.position.set(0, 0.05, 0.18);
    crownGroup.add(crownGem);
    crownGroup.position.set(0, 0.37, 0.03);
    crownGroup.rotation.x = -0.14;
    this.headGroup.add(crownGroup);

    const haloGroup = new THREE.Group();
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.022, 12, 42),
      this.haloMaterial
    );
    haloRing.rotation.x = Math.PI / 2 - 0.14;
    haloGroup.add(haloRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const rune = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.042, 0),
        this.haloMaterial
      );
      rune.position.set(Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42);
      haloGroup.add(rune);
    }
    haloGroup.position.set(0, 0.66, -0.06);
    this.headGroup.add(haloGroup);

    this.equipmentNodes = {
      gem: gemGroup,
      scarf: scarfGroup,
      crown: crownGroup,
      halo: haloGroup,
    };

    // 8. Cristaux d'Ascension en orbite (1 à 8)
    const crystalCount = Math.min(8, Math.max(0, options.ascension));
    for (let i = 0; i < crystalCount; i++) {
      const a = (i / crystalCount) * Math.PI * 2;
      const cMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.078, 0),
        this.haloMaterial
      );
      cMesh.scale.set(0.7, 1.35, 0.7);
      cMesh.position.set(
        Math.cos(a) * 1.24,
        1.16 + Math.sin(a * 2) * 0.22,
        Math.sin(a) * 1.24
      );
      this.ascensionGroup.add(cMesh);
    }
    this.root.add(this.ascensionGroup);

    // 9. Étincelles d'élan pré-allouées (InstancedMesh zéro-GC)
    const sparkCount = 18;
    const sparkGeo = new THREE.OctahedronGeometry(0.038, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: aura.particleHex,
      transparent: true,
      opacity: 0.9,
    });
    this.disposables.push(sparkGeo, sparkMat);
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    this.sparkMesh.frustumCulled = false;
    for (let i = 0; i < sparkCount; i++) {
      this.sparkData.push({
        angle: (i / sparkCount) * Math.PI * 2,
        radius: 0.62 + (i % 4) * 0.2,
        speed: 0.9 + (i % 3) * 0.42,
        phase: (i * 0.67) % (Math.PI * 2),
        yOffset: (i % 5) * 0.34,
      });
    }
    this.root.add(this.sparkMesh);

    this.applyEquipment(options.equippedSlots, options.highlightSlot);
    this.applyAuraFinish(options.auraFinish, options.locked);
    this.applyXpProgress(options.xpProgress ?? (options.locked ? 0 : 1));

    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        this.disposables.push(mesh.geometry);
      }
    });
  }

  public applyEquipment(
    equippedSlots: readonly DragonEquipmentSlotId[],
    highlightSlot: DragonEquipmentSlotId | null
  ): void {
    const activeSet = new Set(equippedSlots);
    (Object.keys(this.equipmentNodes) as DragonEquipmentSlotId[]).forEach(
      (slotId) => {
        const node = this.equipmentNodes[slotId];
        node.visible = activeSet.has(slotId);
        const s = highlightSlot === slotId && node.visible ? 1.15 : 1.0;
        node.scale.setScalar(s);
      }
    );
  }

  public applyAuraFinish(
    auraFinish: DragonAuraFinishId,
    locked: boolean
  ): void {
    const aura = getAuraFinishSpec(auraFinish);
    this.gemMaterial.color.set(aura.gemHex);
    this.gemMaterial.emissive.set(aura.gemHex);
    this.gemMaterial.emissiveIntensity = locked ? 0.3 : 0.72;
    this.haloMaterial.emissive.set(aura.rimHex);
    this.haloMaterial.emissiveIntensity = locked ? 0.24 : 0.55;
    this.forgeOrbMaterial.color.set(aura.gemHex);
    this.forgeOrbMaterial.emissive.set(aura.rimHex);
    _sparkColor.set(aura.particleHex);
    (this.sparkMesh.material as THREE.MeshBasicMaterial).color.copy(_sparkColor);
  }

  public applyXpProgress(xpProgress: number): void {
    const clamped = THREE.MathUtils.clamp(
      Number.isFinite(xpProgress) ? xpProgress : 0,
      0,
      1
    );
    this.currentXpProgress = clamped;
    const total = this.xpRingSegments.length;
    const litCount = this.isLockedPreview ? 0 : Math.round(clamped * total);
    for (let i = 0; i < total; i++) {
      this.xpRingSegments[i].material =
        i < litCount ? this.xpLitMaterial : this.xpUnlitMaterial;
    }
  }

  public update(input: DragonAnimInput): void {
    const dt = Math.min(input.delta, 0.05);
    const t = input.elapsed;
    const damp = (cur: number, target: number, lambda: number) =>
      THREE.MathUtils.damp(cur, target, lambda, dt);

    // 1. Suivi du regard amorti
    this.currentLookX = damp(
      this.currentLookX,
      THREE.MathUtils.clamp(input.lookX, -1, 1),
      8
    );
    this.currentLookY = damp(
      this.currentLookY,
      THREE.MathUtils.clamp(input.lookY, -1, 1),
      8
    );

    // 2. Clignement naturel autonome toutes les 3.1 à 5.4 s
    if (!input.reduced) {
      if (!this.isBlinking && t >= this.nextBlinkAt) {
        this.isBlinking = true;
        this.blinkProgress = 0;
      }
      if (this.isBlinking) {
        this.blinkProgress += dt * 7.8;
        if (this.blinkProgress >= Math.PI) {
          this.isBlinking = false;
          this.blinkProgress = 0;
          this.nextBlinkAt = t + 3.1 + (Math.sin(t * 17.3) + 1) * 1.15;
        }
      }
    }
    const blinkAmount = this.isBlinking ? Math.sin(this.blinkProgress) : 0;

    // 3. Cibles chorégraphiques selon l'humeur active
    let targetBodyY =
      0.065 +
      this.profile.hoverHeight +
      (input.reduced ? 0 : Math.sin(t * 2.0) * 0.026);
    let targetBodyYaw = input.orbitYawOffset;
    const targetBodyPitch = THREE.MathUtils.clamp(
      input.orbitPitchOffset ?? 0,
      -0.32,
      0.32
    );
    let targetHeadPitch = -this.currentLookY * 0.16;
    const targetHeadYaw = this.currentLookX * 0.3;
    let targetHeadRoll = -this.currentLookX * 0.06;
    let targetWingSpread = 0.28 + Math.sin(t * 2.0) * 0.06;
    let targetJawOpen = input.isSpeaking
      ? 0.14 + Math.abs(Math.sin(t * 11)) * 0.13
      : 0.04;
    let lidBase = -0.74;
    let happySquint = 0.06;
    let leftBrowAngle = 0.12;
    let rightBrowAngle = -0.12;
    let browLift = 0.175;
    let cheekAlpha = 0.42;
    let tailSpeed = 2.1;
    let tailAmp = 0.14;
    let sparkIntensity = 0.0;
    let showForgeOrb = false;

    switch (input.mood) {
      case "celebrate":
      case "trumpetFanfare":
      case "levelUp": {
        const hop = Math.abs(Math.sin(t * 5.2));
        targetBodyY += hop * 0.18;
        if (input.mood === "levelUp") {
          targetBodyYaw += Math.sin(t * 2.8) * 0.42;
        }
        targetWingSpread = 0.78 + Math.sin(t * 9.5) * 0.26;
        targetHeadPitch -= 0.1;
        targetJawOpen = 0.24 + Math.sin(t * 8) * 0.08;
        browLift = 0.195;
        happySquint = 0.34;
        cheekAlpha = 0.76;
        tailSpeed = 5.4;
        tailAmp = 0.26;
        sparkIntensity = 1.0;
        break;
      }
      case "streak":
      case "streakFire": {
        targetBodyY += Math.sin(t * 3.6) * 0.055;
        targetWingSpread = 0.68 + Math.sin(t * 6.5) * 0.22;
        targetHeadPitch -= 0.07;
        leftBrowAngle = -0.16;
        rightBrowAngle = 0.16;
        targetJawOpen = 0.18 + Math.sin(t * 7) * 0.06;
        cheekAlpha = 0.56;
        tailSpeed = 4.2;
        tailAmp = 0.22;
        sparkIntensity = 0.85;
        break;
      }
      case "focus":
      case "forging": {
        targetHeadPitch += 0.12;
        targetWingSpread = 0.14 + Math.sin(t * 1.8) * 0.03;
        leftBrowAngle = -0.22;
        rightBrowAngle = 0.22;
        browLift = 0.158;
        lidBase = -0.52;
        tailSpeed = 1.4;
        tailAmp = 0.08;
        sparkIntensity = input.mood === "forging" ? 0.52 : 0.16;
        showForgeOrb = input.mood === "forging";
        break;
      }
      case "wrongWince":
      case "encourage": {
        targetHeadRoll += 0.2;
        targetHeadPitch += 0.06;
        targetWingSpread = 0.1;
        leftBrowAngle = 0.28;
        rightBrowAngle = -0.28;
        browLift = 0.185;
        tailSpeed = 1.3;
        tailAmp = 0.08;
        break;
      }
      case "skeptical": {
        targetHeadRoll -= 0.16;
        leftBrowAngle = 0.3;
        rightBrowAngle = -0.18;
        browLift = 0.18;
        lidBase = -0.54;
        break;
      }
      case "greeting":
      case "proudCoach": {
        targetBodyY += Math.abs(Math.sin(t * 3.2)) * 0.07;
        targetWingSpread = 0.52 + Math.sin(t * 5.2) * 0.16;
        happySquint = 0.26;
        cheekAlpha = 0.65;
        browLift = 0.19;
        tailSpeed = 3.6;
        tailAmp = 0.22;
        sparkIntensity = 0.32;
        break;
      }
      case "resting": {
        targetBodyY =
          0.065 +
          Math.max(0, this.profile.hoverHeight * 0.25) -
          0.015 +
          Math.sin(t * 1.1) * 0.012;
        targetHeadPitch += 0.2;
        targetWingSpread = 0.04;
        lidBase = 0.12;
        cheekAlpha = 0.32;
        tailSpeed = 0.8;
        tailAmp = 0.05;
        break;
      }
      default:
        break;
    }

    // 4. Boost tactile lors d'un clic / caresse sur le dragon
    if (input.tapBoost > 0.01) {
      const b = input.tapBoost;
      targetBodyY += Math.sin(b * Math.PI) * 0.2;
      targetWingSpread += b * 0.52;
      targetHeadRoll += Math.sin(b * Math.PI * 2) * 0.14;
      happySquint = Math.max(happySquint, b * 0.44);
      cheekAlpha = Math.max(cheekAlpha, 0.42 + b * 0.48);
      sparkIntensity = Math.max(sparkIntensity, b);
    }

    // 5. Interpolation amortie (smooth exponential damping)
    this.currentBodyY = damp(this.currentBodyY, targetBodyY, 9);
    this.currentBodyYaw = damp(this.currentBodyYaw, targetBodyYaw, 9);
    this.currentBodyPitch = damp(this.currentBodyPitch, targetBodyPitch, 9);
    this.currentHeadPitch = damp(this.currentHeadPitch, targetHeadPitch, 10);
    this.currentHeadYaw = damp(this.currentHeadYaw, targetHeadYaw, 10);
    this.currentHeadRoll = damp(this.currentHeadRoll, targetHeadRoll, 10);
    this.currentWingSpread = damp(this.currentWingSpread, targetWingSpread, 11);
    this.currentJawOpen = damp(this.currentJawOpen, targetJawOpen, 14);
    this.currentHappySquint = damp(this.currentHappySquint, happySquint, 10);

    // Respiration organique du torse
    const breath = input.reduced ? 0 : Math.sin(t * 2.15) * 0.022;
    this.torsoGroup.scale.set(1 + breath, 1 + breath * 0.8, 1 + breath * 1.15);

    this.bodyGroup.position.y = this.currentBodyY;
    this.bodyGroup.rotation.y = this.currentBodyYaw;
    this.bodyGroup.rotation.x = this.currentBodyPitch;

    // Ombre de contact réactive + astrolabe céleste + pulsation d'évolution imminente
    const shadowScale = Math.max(0.76, 1 - (this.currentBodyY - 0.065) * 0.42);
    this.contactShadow.scale.setScalar(shadowScale);
    if (!input.reduced) {
      if (this.celestialAstrolabeGroup) {
        this.celestialAstrolabeGroup.rotation.z = t * 0.24;
      }
      const effectiveXp = input.xpProgress ?? this.currentXpProgress;
      const imminent =
        !this.isLockedPreview && this.stage < 5 && effectiveXp >= 0.8;
      if (imminent) {
        this.xpLitMaterial.opacity = 0.72 + Math.sin(t * 4.2) * 0.24;
        sparkIntensity = Math.max(sparkIntensity, 0.34);
      } else {
        this.xpLitMaterial.opacity = this.isLockedPreview ? 0.32 : 0.9;
      }
    }

    // Tête, cou & mâchoire
    this.neckGroup.rotation.x = this.currentHeadPitch * 0.35;
    this.neckGroup.rotation.y = this.currentHeadYaw * 0.35;
    this.headGroup.rotation.set(
      this.currentHeadPitch * 0.65,
      this.currentHeadYaw * 0.65,
      this.currentHeadRoll
    );
    this.jawGroup.rotation.x = this.currentJawOpen;

    // Globes oculaires suivant le pointeur
    const eyeYaw = this.currentLookX * 0.28;
    const eyePitch = -this.currentLookY * 0.2;
    this.leftEyePivot.rotation.set(eyePitch, eyeYaw, 0);
    this.rightEyePivot.rotation.set(eyePitch, eyeYaw, 0);

    // Paupières & sourcils
    const lidRot = lidBase + blinkAmount * 0.98;
    this.leftUpperLid.rotation.x = lidRot;
    this.rightUpperLid.rotation.x = lidRot;

    const lowerRot = 0.38 - this.currentHappySquint * 0.46;
    this.leftLowerLid.rotation.x = lowerRot;
    this.rightLowerLid.rotation.x = lowerRot;

    this.leftBrow.position.y = damp(this.leftBrow.position.y, browLift, 10);
    this.rightBrow.position.y = damp(this.rightBrow.position.y, browLift, 10);
    this.leftBrow.rotation.z = damp(
      this.leftBrow.rotation.z,
      Math.PI / 2 + leftBrowAngle,
      10
    );
    this.rightBrow.rotation.z = damp(
      this.rightBrow.rotation.z,
      Math.PI / 2 + rightBrowAngle,
      10
    );

    // Oreilles & joues
    const earPerk =
      input.mood === "wrongWince" || input.mood === "resting"
        ? -0.18
        : 0.06 + input.tapBoost * 0.2;
    this.leftEar.rotation.z = -earPerk;
    this.rightEar.rotation.z = earPerk;
    this.cheekMaterial.opacity = damp(this.cheekMaterial.opacity, cheekAlpha, 8);

    // Ailes balayées vers l'arrière au repos et déployées lors des élans
    const sweepBack = Math.max(0.14, 0.48 - this.currentWingSpread * 0.3);
    const wingLift = -0.12 + this.currentWingSpread * 0.42;
    this.leftWingGroup.rotation.y = -sweepBack;
    this.leftWingGroup.rotation.z = wingLift;
    this.rightWingGroup.rotation.y = sweepBack;
    this.rightWingGroup.rotation.z = -wingLift;

    // Lévitation douce des plumes runiques (Stade V)
    if (this.floatingFeathers.length > 0 && !input.reduced) {
      for (let i = 0; i < this.floatingFeathers.length; i++) {
        const f = this.floatingFeathers[i];
        const baseY = (f.userData.baseY as number) ?? 0;
        f.position.y = baseY + Math.sin(t * 2.6 + i * 1.1) * 0.04;
      }
    }

    // Queue ondulante segmentée
    if (!input.reduced) {
      for (let i = 0; i < this.tailSegments.length; i++) {
        const baseYaw = (this.tailSegments[i].userData.baseYaw as number) ?? 0;
        this.tailSegments[i].rotation.y =
          baseYaw + Math.sin(t * tailSpeed - i * 0.65) * tailAmp * (1 + i * 0.14);
        this.tailSegments[i].rotation.x =
          Math.cos(t * tailSpeed * 0.6 - i * 0.5) * 0.035;
      }
    }

    // Orbe de forge académique
    this.forgeOrbGroup.visible = showForgeOrb;
    if (showForgeOrb && !input.reduced) {
      this.forgeOrbCore.rotation.y = t * 1.8;
      this.forgeOrbCore.rotation.x = t * 1.1;
      this.forgeOrbRing.rotation.z = -t * 2.1;
      this.forgeOrbRing.rotation.x = Math.PI / 3 + Math.sin(t * 2) * 0.25;
    }

    // Auréole céleste & gemme en pulsation vivante
    if (this.equipmentNodes.halo.visible) {
      this.equipmentNodes.halo.rotation.y = t * 0.85;
      this.equipmentNodes.halo.position.y = 0.66 + Math.sin(t * 2.4) * 0.028;
    }
    if (this.equipmentNodes.gem.visible) {
      const highlightBoost = input.highlightSlot === "gem" ? 0.6 : 0;
      this.gemMaterial.emissiveIntensity =
        0.65 + Math.sin(t * 3.1) * 0.2 + highlightBoost;
    }

    // Cristaux d'Ascension en orbite
    if (this.ascensionGroup.children.length > 0 && !input.reduced) {
      this.ascensionGroup.rotation.y = t * 0.42;
      this.ascensionGroup.position.y = Math.sin(t * 1.6) * 0.06;
    }

    // Étincelles pré-allouées (zéro GC)
    const showSparks = sparkIntensity > 0.02 && !input.reduced;
    this.sparkMesh.visible = showSparks;
    if (showSparks) {
      for (let i = 0; i < this.sparkData.length; i++) {
        const d = this.sparkData[i];
        const cycle = ((t * d.speed + d.phase) % 1.8) / 1.8;
        const a = d.angle + t * 0.65;
        const r = d.radius * (0.82 + cycle * 0.42);
        const y = 0.25 + d.yOffset + cycle * 1.45;
        const scale =
          Math.sin(cycle * Math.PI) *
          sparkIntensity *
          (0.68 + (i % 3) * 0.22);
        _dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        _dummy.rotation.set(t * 2 + i, t * 1.5, i);
        _dummy.scale.setScalar(Math.max(0.001, scale));
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    const seen = new Set<{ dispose: () => void }>();
    for (const item of this.disposables) {
      if (!seen.has(item)) {
        seen.add(item);
        item.dispose();
      }
    }
    (this.contactShadow.material as THREE.Material).dispose();
  }
}
