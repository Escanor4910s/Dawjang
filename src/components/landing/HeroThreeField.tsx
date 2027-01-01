import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

interface HeroThreeFieldProps {
  isDark: boolean;
  surface?: "lavender" | "plum";
  centered?: boolean;
}

// Pre-allocated math helpers at module scope (zero GC inside animation loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface PrismSeed {
  nx: number; // -1..1 full frustum span
  ny: number; // -1..1 full frustum span
  z: number;
  vx: number;
  vy: number;
  phase: number;
  bobAmp: number;
  bobFreq: number;
  scale: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  kind: "violet" | "coral" | "lime" | "plum";
}

interface RibbonConfig {
  yBase: number;
  zBase: number;
  height: number;
  waveAmpY: number;
  waveAmpZ: number;
  twistAmp: number;
  freqX: number;
  speed: number;
  phase: number;
  tiltZ: number;
  colorLight: number;
  colorDark: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  opacity: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Full-bleed edge-to-edge chromatic silk & architectural contour flow field.
 * Covers 100% of every corner and edge of the Hero with continuous domain-warped
 * currents, pointer-reactive gravitational ripple, and crisp anti-aliased contour lines.
 */
const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uDark;
  uniform float uScroll;
  uniform vec2 uPointer;
  uniform vec2 uResolution;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * vnoise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    float aspect = max(uResolution.x / max(uResolution.y, 1.0), 0.5);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

    // Subtle pointer field warp across entire viewport
    vec2 ptr = uPointer * vec2(aspect * 0.42, 0.42);
    vec2 toPtr = p - ptr;
    float ptrDist = length(toPtr);
    float ptrSwirl = exp(-ptrDist * 2.6) * 0.22;
    p += vec2(-toPtr.y, toPtr.x) * ptrSwirl;

    // Continuous multi-directional fluid domain warping
    float t = uTime * 0.16;
    vec2 scrollShift = vec2(uScroll * 0.18, -uScroll * 0.34);

    vec2 q = vec2(
      fbm(p * 1.45 + scrollShift + vec2(t * 0.9, -t * 0.5)),
      fbm(p * 1.45 + scrollShift + vec2(-t * 0.6, t * 0.85) + vec2(5.2, 1.3))
    );

    vec2 r = vec2(
      fbm(p * 1.8 + 2.35 * q + vec2(1.7, 9.2) + vec2(t * 0.55, t * 0.32)),
      fbm(p * 1.8 + 2.35 * q + vec2(8.3, 2.8) + vec2(-t * 0.48, t * 0.4))
    );

    float field = fbm(p * 1.55 + 2.1 * r);

    // Sweeping panoramic chromatic wave bands reaching all 4 corners
    float diagWaveA = sin(p.x * 2.3 + p.y * 1.85 + r.x * 4.4 - uTime * 0.45) * 0.5 + 0.5;
    float diagWaveB = cos(p.x * 1.7 - p.y * 2.45 + r.y * 4.2 + uTime * 0.38) * 0.5 + 0.5;
    float diagWaveC = sin((p.x - p.y) * 2.9 + field * 5.2 - uTime * 0.52) * 0.5 + 0.5;

    // Light Mode Palette (Lavender Mist + Electric Violet + Coral + Acid Lime)
    vec3 lBase   = vec3(0.945, 0.929, 1.000); // #F1EDFF
    vec3 lViolet = vec3(0.675, 0.585, 1.000); // Luminous soft-electric violet
    vec3 lCoral  = vec3(0.985, 0.635, 0.565); // Vivid warm coral silk
    vec3 lLime   = vec3(0.875, 0.985, 0.460); // Crisp acid lime highlight
    vec3 lSky    = vec3(0.670, 0.800, 1.000); // Cool azure sheen

    vec3 lightCol = lBase;
    lightCol = mix(lightCol, lViolet, smoothstep(0.28, 0.82, diagWaveA) * 0.62);
    lightCol = mix(lightCol, lCoral,  smoothstep(0.38, 0.88, diagWaveB) * 0.54);
    lightCol = mix(lightCol, lSky,    smoothstep(0.45, 0.90, q.x) * 0.36);
    lightCol = mix(lightCol, lLime,   smoothstep(0.56, 0.94, diagWaveC * field * 1.5) * 0.66);

    // Dark Mode / Velvet Plum Palette
    vec3 dBase   = vec3(0.086, 0.062, 0.145); // Deep velvet plum
    vec3 dViolet = vec3(0.380, 0.250, 0.820); // Electric violet current
    vec3 dCoral  = vec3(0.840, 0.310, 0.250); // Warm coral silk wave
    vec3 dLime   = vec3(0.750, 0.940, 0.270); // Acid lime energy line
    vec3 dSky    = vec3(0.220, 0.360, 0.720); // Deep cobalt tide

    vec3 darkCol = dBase;
    darkCol = mix(darkCol, dViolet, smoothstep(0.25, 0.80, diagWaveA) * 0.62);
    darkCol = mix(darkCol, dCoral,  smoothstep(0.40, 0.88, diagWaveB) * 0.46);
    darkCol = mix(darkCol, dSky,    smoothstep(0.42, 0.88, q.y) * 0.38);
    darkCol = mix(darkCol, dLime,   smoothstep(0.62, 0.95, diagWaveC * field * 1.55) * 0.36);

    vec3 col = mix(lightCol, darkCol, uDark);

    // Architectural Topographic Contour Isolines sweeping seamlessly corner-to-corner
    float contourPhase = field * 11.5 + diagWaveA * 2.2 - uTime * 0.18;
    float contourDist = abs(fract(contourPhase) - 0.5);
    float contourLine = 1.0 - smoothstep(0.0, 0.032, contourDist);

    // Secondary fine architectural cross-meridians
    float meridianPhase = (p.x * 1.9 - p.y * 1.45 + q.y * 1.8) * 5.2 + uTime * 0.12;
    float meridianDist = abs(fract(meridianPhase) - 0.5);
    float meridianLine = (1.0 - smoothstep(0.0, 0.02, meridianDist)) * 0.45;

    vec3 lineColorLight = mix(vec3(0.106, 0.078, 0.161), vec3(0.427, 0.290, 1.000), diagWaveA);
    vec3 lineColorDark  = mix(vec3(0.851, 0.984, 0.322), vec3(0.950, 0.460, 0.370), diagWaveB);
    vec3 lineCol = mix(lineColorLight, lineColorDark, uDark);

    float lineStrength = mix(0.20, 0.26, uDark);
    col = mix(col, lineCol, clamp((contourLine + meridianLine) * lineStrength, 0.0, 0.42));

    // Luminous pointer kinetic sheen
    float ptrGlow = exp(-ptrDist * 3.1) * 0.16;
    vec3 glowTint = mix(vec3(0.851, 0.984, 0.322), vec3(0.520, 0.400, 1.000), uDark);
    col += glowTint * ptrGlow;

    // Subtle filmic grain for rich tactile print depth (eliminates 8-bit banding)
    float grain = (hash(gl_FragCoord.xy + fract(uTime) * 60.0) - 0.5) * 0.022;
    col += grain;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const RIBBON_CONFIGS: RibbonConfig[] = [
  {
    yBase: 3.9,
    zBase: -4.2,
    height: 1.05,
    waveAmpY: 0.95,
    waveAmpZ: 1.35,
    twistAmp: 0.85,
    freqX: 0.26,
    speed: 0.72,
    phase: 0.0,
    tiltZ: -0.14,
    colorLight: 0x6d4aff,
    colorDark: 0x8566ff,
    metalness: 0.52,
    roughness: 0.22,
    clearcoat: 0.9,
    opacity: 0.82,
  },
  {
    yBase: -3.6,
    zBase: -3.4,
    height: 1.18,
    waveAmpY: 1.05,
    waveAmpZ: 1.45,
    twistAmp: 0.92,
    freqX: 0.23,
    speed: -0.66,
    phase: 1.6,
    tiltZ: 0.13,
    colorLight: 0xf2644e,
    colorDark: 0xff755f,
    metalness: 0.28,
    roughness: 0.26,
    clearcoat: 0.95,
    opacity: 0.84,
  },
  {
    yBase: 0.4,
    zBase: -6.4,
    height: 1.35,
    waveAmpY: 1.4,
    waveAmpZ: 1.6,
    twistAmp: 0.75,
    freqX: 0.19,
    speed: 0.54,
    phase: 3.1,
    tiltZ: 0.24,
    colorLight: 0xd9fb52,
    colorDark: 0xd9fb52,
    metalness: 0.34,
    roughness: 0.2,
    clearcoat: 0.88,
    opacity: 0.78,
  },
  {
    yBase: 2.0,
    zBase: -7.8,
    height: 0.82,
    waveAmpY: 1.25,
    waveAmpZ: 1.2,
    twistAmp: 1.05,
    freqX: 0.31,
    speed: -0.82,
    phase: 4.5,
    tiltZ: -0.22,
    colorLight: 0x1b1429,
    colorDark: 0x8bb4ff,
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1.0,
    opacity: 0.72,
  },
  {
    yBase: -1.6,
    zBase: -5.2,
    height: 0.76,
    waveAmpY: 1.15,
    waveAmpZ: 1.3,
    twistAmp: 0.95,
    freqX: 0.29,
    speed: 0.78,
    phase: 2.3,
    tiltZ: -0.18,
    colorLight: 0x8bb4ff,
    colorDark: 0xfde957,
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.85,
    opacity: 0.74,
  },
];

/**
 * Full-Viewport Edge-to-Edge Kinetic 3D Field for DawJang's Hero, Tarifs, and Auth stages.
 * Combines:
 * 1) Full-screen GLSL domain-warped chromatic silk & architectural contour flow field (100% corner-to-corner)
 * 2) Five panoramic PBR sculpted 3D kinetic ribbons sweeping dynamically across the full frustum
 * 3) 76 spatial faceted architectural prisms drifting across all four quadrants with pointer & scroll parallax
 */
export const HeroThreeField: React.FC<HeroThreeFieldProps> = ({
  isDark,
  surface = "lavender",
  centered = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDarkRef = useRef<boolean>(isDark || surface === "plum");

  useEffect(() => {
    isDarkRef.current = isDark || surface === "plum";
  }, [isDark, surface]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 420);

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2)
    );
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 0, 12.2);

    // Procedural Studio Environment Map for crisp PBR reflections on ribbons & prisms
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xfff9f2, 0x362862, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.3);
    keyLight.position.set(9, 11, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9b80ff, 1.55);
    rimLight.position.set(-10, -4, 6);
    scene.add(rimLight);

    const limeFill = new THREE.PointLight(0xd9fb52, 1.25, 34);
    limeFill.position.set(5, -5, 4);
    scene.add(limeFill);

    const disposables: Array<{ dispose: () => void }> = [];

    // =========================================================================
    // LAYER 1 — FULL-VIEWPORT EDGE-TO-EDGE GLSL CHROMATIC SILK & CONTOUR FIELD
    // =========================================================================
    const backdropZ = -14;
    const backdropUniforms = {
      uTime: { value: 0 },
      uDark: { value: isDarkRef.current ? 1.0 : 0.0 },
      uScroll: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uResolution: { value: new THREE.Vector2(width, height) },
    };

    const backdropGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const backdropMat = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      uniforms: backdropUniforms,
      depthWrite: false,
      depthTest: false,
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 0, backdropZ);
    backdropMesh.renderOrder = -10;
    scene.add(backdropMesh);
    disposables.push(backdropGeo, backdropMat);

    const getVisibleSpanAtZ = (zPos: number) => {
      const dist = Math.abs(camera.position.z - zPos);
      const vFovRad = (camera.fov * Math.PI) / 180;
      const visH = 2 * Math.tan(vFovRad / 2) * dist;
      const visW = visH * camera.aspect;
      return { visW, visH };
    };

    const syncBackdropScale = () => {
      const { visW, visH } = getVisibleSpanAtZ(backdropZ);
      backdropMesh.scale.set(visW * 1.18, visH * 1.18, 1);
    };
    syncBackdropScale();

    // =========================================================================
    // LAYER 2 — FIVE PANORAMIC EDGE-TO-EDGE 3D SCULPTED KINETIC RIBBONS
    // =========================================================================
    const ribbonsGroup = new THREE.Group();
    scene.add(ribbonsGroup);

    const ribbonEntries: Array<{
      cfg: RibbonConfig;
      mesh: THREE.Mesh;
      geo: THREE.PlaneGeometry;
      mat: THREE.MeshPhysicalMaterial;
      basePos: Float32Array;
    }> = [];

    const ribbonSegX = 72;
    const ribbonSegY = 4;

    for (const cfg of RIBBON_CONFIGS) {
      const geo = new THREE.PlaneGeometry(34, cfg.height, ribbonSegX, ribbonSegY);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const basePos = new Float32Array(posAttr.array);

      const mat = new THREE.MeshPhysicalMaterial({
        color: isDarkRef.current ? cfg.colorDark : cfg.colorLight,
        metalness: cfg.metalness,
        roughness: cfg.roughness,
        clearcoat: cfg.clearcoat,
        clearcoatRoughness: 0.14,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: cfg.opacity,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, cfg.yBase, cfg.zBase);
      mesh.rotation.z = cfg.tiltZ;
      ribbonsGroup.add(mesh);

      disposables.push(geo, mat);
      ribbonEntries.push({ cfg, mesh, geo, mat, basePos });
    }

    // =========================================================================
    // LAYER 3 — FULL-VIEWPORT SPATIAL FACETED ARCHITECTURAL PRISMS (76 SHARDS)
    // =========================================================================
    const prismCount = 76;
    const prismGeo = new THREE.OctahedronGeometry(0.24, 0);
    const prismMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.48,
      roughness: 0.2,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const prismMesh = new THREE.InstancedMesh(prismGeo, prismMat, prismCount);
    prismMesh.frustumCulled = false;
    scene.add(prismMesh);
    disposables.push(prismGeo, prismMat);

    // Deterministic stratified distribution covering 100% of all 4 quadrants & edges
    const prismSeeds: PrismSeed[] = [];
    const kinds: PrismSeed["kind"][] = ["violet", "coral", "lime", "plum"];

    for (let i = 0; i < prismCount; i++) {
      // Golden-ratio Halton-like spread guarantees zero bare corners
      const cols = 10;
      const rows = 8;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const jitterX = Math.sin(i * 12.9898) * 0.08;
      const jitterY = Math.cos(i * 78.233) * 0.08;
      const nx = -1.04 + ((col + 0.5) / cols) * 2.08 + jitterX;
      const ny = -1.02 + ((row + 0.5) / rows) * 2.04 + jitterY;
      const z = -9.5 + ((i * 1.618) % 1) * 7.8;

      prismSeeds.push({
        nx,
        ny,
        z,
        vx: (i % 2 === 0 ? 1 : -1) * (0.018 + (i % 5) * 0.006),
        vy: ((i % 3) - 1) * 0.012,
        phase: i * 0.73,
        bobAmp: 0.18 + (i % 4) * 0.07,
        bobFreq: 0.55 + (i % 6) * 0.14,
        scale: 0.55 + (i % 5) * 0.24,
        rotX: 0.35 + (i % 4) * 0.22,
        rotY: 0.42 + (i % 5) * 0.18,
        rotZ: 0.22 + (i % 3) * 0.16,
        kind: kinds[i % kinds.length],
      });
    }

    const applyPaletteColors = (darkMode: boolean) => {
      for (let i = 0; i < prismCount; i++) {
        const k = prismSeeds[i].kind;
        if (k === "violet") _color.setHex(darkMode ? 0x9b80ff : 0x6d4aff);
        else if (k === "coral") _color.setHex(darkMode ? 0xff7b66 : 0xf2644e);
        else if (k === "lime") _color.setHex(0xd9fb52);
        else _color.setHex(darkMode ? 0x8bb4ff : 0x1b1429);
        prismMesh.setColorAt(i, _color);
      }
      if (prismMesh.instanceColor) {
        prismMesh.instanceColor.needsUpdate = true;
      }

      for (const entry of ribbonEntries) {
        entry.mat.color.setHex(
          darkMode ? entry.cfg.colorDark : entry.cfg.colorLight
        );
      }
    };
    applyPaletteColors(isDarkRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // INTERACTION & SMOOTH EXPONENTIAL DAMPING STATE
    // =========================================================================
    let targetPointerX = 0;
    let targetPointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let targetScroll = 0;
    let smoothScroll = 0;
    let darkBlend = isDarkRef.current ? 1 : 0;
    let lastAppliedDark = isDarkRef.current;
    let inViewport = true;
    let elapsed = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetPointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      targetPointerY = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };

    const onScroll = () => {
      targetScroll = Math.min(window.scrollY / Math.max(window.innerHeight, 1), 1.6);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 320);
        const h = Math.max(Math.floor(entry.contentRect.height), 420);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        backdropUniforms.uResolution.value.set(w, h);
        syncBackdropScale();
      }
    });
    resizeObserver.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        inViewport = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const updateFrame = (dt: number) => {
      elapsed += dt;

      const dampFactor = 1 - Math.exp(-4.5 * dt);
      smoothPointerX += (targetPointerX - smoothPointerX) * dampFactor;
      smoothPointerY += (targetPointerY - smoothPointerY) * dampFactor;
      smoothScroll += (targetScroll - smoothScroll) * dampFactor;

      const darkTarget = isDarkRef.current ? 1 : 0;
      darkBlend += (darkTarget - darkBlend) * (1 - Math.exp(-6.0 * dt));
      if (isDarkRef.current !== lastAppliedDark) {
        lastAppliedDark = isDarkRef.current;
        applyPaletteColors(isDarkRef.current);
      }

      // 1. Update Full-Viewport Shader Uniforms
      backdropUniforms.uTime.value = elapsed;
      backdropUniforms.uDark.value = darkBlend;
      backdropUniforms.uScroll.value = smoothScroll;
      backdropUniforms.uPointer.value.set(smoothPointerX, smoothPointerY);

      // 2. Smooth Camera Parallax (centered symmetry on Hero, slight bias elsewhere)
      const camBiasX = centered ? 0 : -0.35;
      camera.position.x = camBiasX + smoothPointerX * 0.72;
      camera.position.y = smoothPointerY * 0.5 - smoothScroll * 0.85;
      camera.lookAt(camBiasX * 0.3, -smoothScroll * 0.25, -4);

      // Keep full-screen backdrop locked perpendicular to camera center
      backdropMesh.position.x = camera.position.x * 0.35;
      backdropMesh.position.y = camera.position.y * 0.35;

      // 3. Undulate Panoramic 3D Kinetic Ribbons Across Full Width & Height
      const { visW: midVisW, visH: midVisH } = getVisibleSpanAtZ(-5);
      const ribbonScaleX = Math.max(1.0, (midVisW * 1.38) / 34);
      const ribbonSpreadY = Math.max(0.85, midVisH / 10.5);

      for (let rIdx = 0; rIdx < ribbonEntries.length; rIdx++) {
        const entry = ribbonEntries[rIdx];
        const { cfg, geo, basePos, mesh } = entry;
        mesh.scale.x = ribbonScaleX;
        mesh.position.y =
          cfg.yBase * ribbonSpreadY +
          Math.sin(elapsed * 0.42 + cfg.phase) * 0.45 +
          smoothPointerY * (rIdx % 2 === 0 ? 0.55 : -0.45) -
          smoothScroll * (0.4 + rIdx * 0.14);

        const posAttr = geo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const vertCount = posAttr.count;

        for (let v = 0; v < vertCount; v++) {
          const i3 = v * 3;
          const bx = basePos[i3];
          const by = basePos[i3 + 1];

          const waveArg = bx * cfg.freqX + elapsed * cfg.speed + cfg.phase;
          const waveY =
            Math.sin(waveArg) * cfg.waveAmpY +
            Math.cos(waveArg * 0.55 - elapsed * 0.35) * (cfg.waveAmpY * 0.42);
          const waveZ =
            Math.cos(waveArg * 0.85) * cfg.waveAmpZ +
            Math.sin(bx * 0.14 - elapsed * 0.5) * 0.65;

          // Smooth ribbon twist around its longitudinal X axis
          const twistAngle = Math.sin(waveArg * 0.72) * cfg.twistAmp + smoothPointerX * 0.35;
          const cosT = Math.cos(twistAngle);
          const sinT = Math.sin(twistAngle);

          arr[i3] = bx;
          arr[i3 + 1] = by * cosT + waveY;
          arr[i3 + 2] = by * sinT + waveZ;
        }
        posAttr.needsUpdate = true;
        geo.computeVertexNormals();
      }

      // 4. Stream Spatial Prisms Across Entire 3D Frustum (All 4 Quadrants)
      for (let i = 0; i < prismCount; i++) {
        const s = prismSeeds[i];
        const { visW, visH } = getVisibleSpanAtZ(s.z);

        // Seamless wrapping horizontal/vertical drift across the full screen
        let wrappedNx = ((s.nx + elapsed * s.vx + 1.15) % 2.3 + 2.3) % 2.3 - 1.15;
        let wrappedNy = ((s.ny + elapsed * s.vy + 1.12) % 2.24 + 2.24) % 2.24 - 1.12;

        // Gentle pointer parallax depth shift
        const depthFactor = 0.25 + (s.z + 10) * 0.045;
        wrappedNx += smoothPointerX * 0.04 * depthFactor;
        wrappedNy += smoothPointerY * 0.04 * depthFactor;

        const px = wrappedNx * (visW * 0.52);
        const py =
          wrappedNy * (visH * 0.52) +
          Math.sin(elapsed * s.bobFreq + s.phase) * s.bobAmp;
        const pz = s.z + Math.cos(elapsed * 0.6 + s.phase) * 0.35;

        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(
          elapsed * s.rotX + s.phase,
          elapsed * s.rotY + s.phase * 0.7,
          elapsed * s.rotZ
        );
        const breathe =
          s.scale * (0.9 + Math.sin(elapsed * 1.1 + s.phase) * 0.14);
        _dummy.scale.set(breathe * 0.85, breathe * 1.25, breathe * 0.85);
        _dummy.updateMatrix();
        prismMesh.setMatrixAt(i, _dummy.matrix);
      }
      prismMesh.instanceMatrix.needsUpdate = true;

      // Subtle living light sweep across the scene
      limeFill.position.x = Math.sin(elapsed * 0.55) * 9 + smoothPointerX * 3;
      limeFill.position.y = Math.cos(elapsed * 0.42) * 5 + smoothPointerY * 2;
    };

    // Draw initial crisp frame immediately
    updateFrame(0.016);
    renderer.render(scene, camera);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext();
      if ("fenceSync" in gl && typeof gl.fenceSync === "function") {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const state = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (state === gl2.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (inViewport && !document.hidden) {
        updateFrame(dt);
        renderer.render(scene, camera);
      }

      if (reducedMotion) return;

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (!reducedMotion) {
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      resizeObserver.disconnect();
      io.disconnect();

      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [centered]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none overflow-hidden"
    />
  );
};
