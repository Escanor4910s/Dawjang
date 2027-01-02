// src/gamification/mascot/dragonSculptMaterials.ts
// Moteur procédural de textures PBR haute définition (512×512) pour la mascotte 3D DawJang :
// - Cartes d'écailles organiques (albedo sRGB + normal map tangente Sobel + roughness map satinée)
// - Plaques ventrales crème sculptées avec relief de stries douces
// - Coquille d'œuf en céramique ivoire à chevrons terracotta (Stade I)
// - Cornes dorées annelées avec relief strié
// - Yeux sphériques expressifs haute définition (iris émeraude profond, sous-diffusion lumineuse, double reflet)
// - Injection Fresnel velours douce (onBeforeCompile) pour un contour sculptural propre sur fond clair ou sombre

import * as THREE from "three";

export interface ScaleTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface BellyTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
}

export interface HornTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
}

/**
 * Convertit un champ de hauteur [0..1] en normal map tangent-space linéaire (Sobel 3×3)
 * pour un vrai micro-relief d'écailles et d'anneaux réagissant à la lumière studio 360°.
 */
function heightFieldToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = dz * invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Génère le trio PBR d'écailles satinées (albedo 512×512 + normal map tangente + roughness map) :
 * finition figurine d'atelier résine/céramique satinée (zéro plastique brillant bon marché).
 */
export function createSculptedScaleTextureSet(
  primaryHex: string,
  secondaryHex: string,
  highlightHex: string,
  anisotropy: number
): ScaleTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  const heights = new Float32Array(size * size);
  const cols = 12;
  const rows = 14;
  const cellW = size / cols;
  const cellH = size / rows;

  if (ctx && rCtx) {
    // Base douce dégradée (haut lumineux → bas plus dense)
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, primaryHex);
    grad.addColorStop(0.7, primaryHex);
    grad.addColorStop(1, secondaryHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Base roughness : satiné mat organique (0.56)
    rCtx.fillStyle = "rgb(148, 148, 148)";
    rCtx.fillRect(0, 0, size, size);

    // Dessin imbriqué d'écailles en goutte/losange arrondi
    for (let r = -1; r <= rows + 1; r++) {
      for (let c = -1; c <= cols + 1; c++) {
        const cx = (c + (r % 2 === 0 ? 0.5 : 0)) * cellW;
        const cy = r * cellH;
        const rx = cellW * 0.52;
        const ry = cellH * 0.64;

        // Ombre portée très fine sous chaque écaille
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2.5, rx * 0.96, ry * 0.92, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(6, 22, 16, 0.14)";
        ctx.fill();
        ctx.restore();

        // Corps de l'écaille avec dégradé interne doux
        const sg = ctx.createRadialGradient(
          cx,
          cy - ry * 0.28,
          rx * 0.12,
          cx,
          cy,
          ry * 1.05
        );
        sg.addColorStop(0, `${highlightHex}2E`);
        sg.addColorStop(0.55, "rgba(255, 255, 255, 0.03)");
        sg.addColorStop(1, "rgba(8, 28, 20, 0.16)");

        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.94, ry * 0.88, 0, 0, Math.PI * 2);
        ctx.fillStyle = sg;
        ctx.fill();

        // Liséré fin lumineux sur la crête de l'écaille
        ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Variation de rugosité : crête légèrement plus satinée (124), creux plus mat (178)
        const rg = rCtx.createRadialGradient(cx, cy - ry * 0.2, 2, cx, cy, ry);
        rg.addColorStop(0, "rgb(122, 122, 122)");
        rg.addColorStop(0.75, "rgb(148, 148, 148)");
        rg.addColorStop(1, "rgb(184, 184, 184)");
        rCtx.beginPath();
        rCtx.ellipse(cx, cy, rx * 0.94, ry * 0.88, 0, 0, Math.PI * 2);
        rCtx.fillStyle = rg;
        rCtx.fill();
      }
    }

    // Micro-grain organique ultra subtil (évite l'aspect plastique synthétique)
    ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
    for (let i = 0; i < 420; i++) {
      const px = (i * 197.3) % size;
      const py = (i * 311.7) % size;
      ctx.fillRect(px, py, 2, 2);
    }
  }

  // Champ de hauteur analytique pour normal map (dômes d'écailles doux et propres)
  const hSize = 256;
  const hField = new Float32Array(hSize * hSize);
  const hCellW = hSize / cols;
  const hCellH = hSize / rows;
  for (let y = 0; y < hSize; y++) {
    const rApprox = Math.floor(y / hCellH);
    for (let x = 0; x < hSize; x++) {
      let maxH = 0;
      for (let dr = -1; dr <= 1; dr++) {
        const rr = rApprox + dr;
        const offsetX = ((rr % 2) + 2) % 2 === 0 ? 0.5 : 0;
        const cApprox = Math.floor(x / hCellW - offsetX);
        for (let dc = -1; dc <= 1; dc++) {
          const cx = (cApprox + dc + offsetX) * hCellW;
          const cy = rr * hCellH;
          const nx = (x - cx) / (hCellW * 0.54);
          const ny = (y - cy) / (hCellH * 0.66);
          const d2 = nx * nx + ny * ny;
          if (d2 < 1) {
            // Dôme d'écaille doux, légèrement relevé vers le bas
            const dome = Math.sqrt(1 - d2) * (0.85 + 0.15 * Math.max(0, ny));
            if (dome > maxH) maxH = dome;
          }
        }
      }
      hField[y * hSize + x] = maxH;
    }
  }
  void heights;

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = Math.max(1, anisotropy);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = Math.max(1, anisotropy);

  const normalMap = heightFieldToNormalTexture(hField, hSize, 1.35, anisotropy, 2, 2);

  return { map, normalMap, roughnessMap };
}

/**
 * Plaques ventrales crème ivoire chaudes avec courbure de segments et relief normal doux.
 */
export function createSculptedBellyTextureSet(
  bellyHex: string,
  anisotropy: number
): BellyTextureSet {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const bands = 9;

  if (ctx) {
    const baseGrad = ctx.createLinearGradient(0, 0, size, 0);
    baseGrad.addColorStop(0, "#E9D6B5");
    baseGrad.addColorStop(0.22, bellyHex);
    baseGrad.addColorStop(0.78, bellyHex);
    baseGrad.addColorStop(1, "#E9D6B5");
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    const step = size / bands;
    for (let i = 0; i < bands; i++) {
      const y = i * step;
      // Sillon courbé délicat entre les plaques ventrales (fidèle aux portraits DawJang)
      ctx.beginPath();
      ctx.moveTo(0, y + 2);
      ctx.quadraticCurveTo(size * 0.5, y + 9, size, y + 2);
      ctx.strokeStyle = "rgba(146, 108, 62, 0.24)";
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, y + 4.5);
      ctx.quadraticCurveTo(size * 0.5, y + 11.5, size, y + 4.5);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.36)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  const hSize = 128;
  const hField = new Float32Array(hSize * hSize);
  for (let y = 0; y < hSize; y++) {
    for (let x = 0; x < hSize; x++) {
      const u = x / hSize;
      const arch = Math.sin(u * Math.PI) * 3.5;
      const v = (((y - arch) / hSize) * bands + bands) % 1;
      // Bombé doux de chaque plaque avec sillon arrondi aux bords
      hField[y * hSize + x] = Math.sin(v * Math.PI);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.max(1, anisotropy);

  const normalMap = heightFieldToNormalTexture(hField, hSize, 1.2, anisotropy, 1, 1);

  return { map, normalMap };
}

/**
 * Texture de cornes dorées annelées (stries de croissance naturelles, fidèles aux 5 portraits).
 */
export function createRibbedHornTextureSet(
  baseHex: string,
  tipHex: string,
  anisotropy: number
): HornTextureSet {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rings = 8;

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.75, baseHex);
    grad.addColorStop(1, tipHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const step = size / rings;
    for (let i = 0; i < rings; i++) {
      const x = i * step;
      ctx.fillStyle = "rgba(110, 62, 14, 0.22)";
      ctx.fillRect(x, 0, 4, size);
      ctx.fillStyle = "rgba(255, 250, 220, 0.28)";
      ctx.fillRect(x + 4, 0, 3, size);
    }
  }

  const hSize = 128;
  const hField = new Float32Array(hSize * hSize);
  for (let y = 0; y < hSize; y++) {
    for (let x = 0; x < hSize; x++) {
      const u = ((x / hSize) * rings) % 1;
      hField[y * hSize + x] = Math.sin(u * Math.PI);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.max(1, anisotropy);

  const normalMap = heightFieldToNormalTexture(hField, hSize, 1.5, anisotropy, 1, 1);
  return { map, normalMap };
}

/**
 * Coquille d'œuf en céramique ivoire avec bande chevron terracotta et pois peints (Stade I).
 */
export function createEggshellCanvasTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Céramique crème chaude légèrement ombrée en base
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#FFF9EC");
    grad.addColorStop(0.65, "#F9EDD5");
    grad.addColorStop(1, "#EAD6B5");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Chevron terracotta peint à la main (fidèle à dragon-stage-1.png)
    const zigCount = 10;
    const step = w / zigCount;
    ctx.strokeStyle = "#DF663D";
    ctx.lineWidth = 14;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i <= zigCount; i++) {
      const x = i * step;
      const y = i % 2 === 0 ? h * 0.44 : h * 0.64;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Pois terracotta rythmés sous les crêtes du chevron
    ctx.fillStyle = "#DF663D";
    for (let i = 0; i < zigCount; i++) {
      const x = (i + 0.5) * step;
      const y = i % 2 === 0 ? h * 0.31 : h * 0.75;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fissure délicate gravée près du bord cassé
    ctx.strokeStyle = "#2A3E33";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.48, 0);
    ctx.lineTo(w * 0.5, 28);
    ctx.lineTo(w * 0.47, 52);
    ctx.moveTo(w * 0.5, 28);
    ctx.lineTo(w * 0.53, 46);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, anisotropy);
  return tex;
}

/**
 * Texture rayée académique carmin et or pour l'écharpe tissée (Stade III+).
 */
export function createAcademicScarfTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#C84B31";
    ctx.fillRect(0, 0, size, size);

    // Bandes dorées tissées
    for (let i = 0; i < 6; i++) {
      const x = i * (size / 6);
      ctx.fillStyle = "#F4B942";
      ctx.fillRect(x + 8, 0, 12, size);
      ctx.fillStyle = "#9E311C";
      ctx.fillRect(x + 24, 0, 5, size);
    }

    // Trame fine textile croisée
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1);
    }
    ctx.fillStyle = "rgba(0, 0, 0, 0.06)";
    for (let x = 0; x < size; x += 4) {
      ctx.fillRect(x, 0, 1, size);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = Math.max(1, anisotropy);
  return tex;
}

/**
 * Texture sphérique d'œil haute définition (1024×512 équirectangulaire centrée sur u=0.5, v=0.5) :
 * grands yeux profonds et chaleureux fidèles au design DawJang, avec croissant de sous-diffusion
 * lumineuse dans le bas de l'iris et double reflet spéculaire cristallin (regard vivant 360°).
 */
export function createExpressiveEyeballTexture(
  irisDeepHex: string,
  irisGlowHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Sclère porcelaine ivoire douce
    ctx.fillStyle = "#FFFEFA";
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const irisRx = 142;
    const irisRy = 158;

    // Ombre ambiante subtile sous la paupière supérieure
    const topShade = ctx.createLinearGradient(0, cy - irisRy * 1.15, 0, cy + irisRy * 0.2);
    topShade.addColorStop(0, "rgba(18, 32, 26, 0.16)");
    topShade.addColorStop(1, "rgba(18, 32, 26, 0)");
    ctx.fillStyle = topShade;
    ctx.fillRect(cx - irisRx * 1.5, cy - irisRy * 1.2, irisRx * 3, irisRy * 1.4);

    // Anneau limbique net et profond
    ctx.fillStyle = "#0B1E17";
    ctx.beginPath();
    ctx.ellipse(cx, cy, irisRx + 7, irisRy + 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corps principal de l'iris (riche dégradé vertical profond → lumineux en bas)
    const irisGrad = ctx.createLinearGradient(cx, cy - irisRy, cx, cy + irisRy);
    irisGrad.addColorStop(0, "#091B14");
    irisGrad.addColorStop(0.38, irisDeepHex);
    irisGrad.addColorStop(0.76, irisGlowHex);
    irisGrad.addColorStop(1, "#0D241B");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Croissant de sous-diffusion lumineuse dans la moitié inférieure (signature Pixar/Ghibli)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, irisRx - 8, irisRy - 8, 0, 0, Math.PI * 2);
    ctx.clip();
    const crescent = ctx.createRadialGradient(
      cx,
      cy + irisRy * 0.62,
      10,
      cx,
      cy + irisRy * 0.55,
      irisRx * 0.95
    );
    crescent.addColorStop(0, "rgba(255, 248, 210, 0.65)");
    crescent.addColorStop(0.45, `${irisGlowHex}66`);
    crescent.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = crescent;
    ctx.fillRect(cx - irisRx, cy - irisRy, irisRx * 2, irisRy * 2);

    // Fines fibres radiaires organiques
    ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(255, 250, 228, 0.14)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 68);
      ctx.lineTo(Math.cos(a) * (irisRx - 12), Math.sin(a) * (irisRy - 12));
      ctx.stroke();
    }
    ctx.restore();

    // Grande pupille profonde et chaleureuse (regard bienveillant et curieux)
    ctx.fillStyle = "#06100C";
    ctx.beginPath();
    ctx.ellipse(cx, cy - 4, 72, 84, 0, 0, Math.PI * 2);
    ctx.fill();

    // Grand reflet spéculaire principal (haut gauche — donne toute la vie au regard)
    ctx.fillStyle = "rgba(255, 255, 255, 0.98)";
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy - 52, 34, 42, -0.28, 0, Math.PI * 2);
    ctx.fill();

    // Reflet secondaire rond (bas droit)
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(cx + 46, cy + 48, 16, 0, Math.PI * 2);
    ctx.fill();

    // Micro-éclat cristallin en haut droit
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.arc(cx + 34, cy - 62, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  return tex;
}

/**
 * Ajoute un léger rebond Fresnel velours sur le matériau PBR d'écailles via onBeforeCompile
 * afin de détacher proprement la silhouette du dragon sur tout fond sans perdre les ombres PBR.
 */
export function applySculptRimSheen(
  material: THREE.MeshPhysicalMaterial,
  rimColorHex: string,
  intensity = 0.24
): void {
  const rimCol = new THREE.Color(rimColorHex);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSculptRimColor = { value: rimCol };
    shader.uniforms.uSculptRimIntensity = { value: intensity };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uSculptRimColor;
        uniform float uSculptRimIntensity;`
      )
      .replace(
        "#include <dithering_fragment>",
        `float sculptFresnel = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.6);
        gl_FragColor.rgb += uSculptRimColor * sculptFresnel * uSculptRimIntensity;
        #include <dithering_fragment>`
      );
  };
  material.customProgramCacheKey = () =>
    `dawjang-sculpt-rim-${rimColorHex}-${intensity}`;
}
