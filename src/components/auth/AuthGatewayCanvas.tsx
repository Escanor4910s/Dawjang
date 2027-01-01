import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

interface AuthGatewayCanvasProps {
  isDark: boolean;
  mode: "signin" | "signup" | "magic" | "reset";
  progress: number; // 0..1 based on filled credentials / step
  submitting: boolean;
}

const _color = new THREE.Color();
const _targetBg = new THREE.Color();
const _currentBg = new THREE.Color();
const _targetAccent = new THREE.Color();
const _currentAccent = new THREE.Color();
const _dummy = new THREE.Object3D();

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

function getModeAccentHex(mode: AuthGatewayCanvasProps["mode"]): number {
  if (mode === "signup") return 0xd9fb52; // Neo Acid Lime creation energy
  if (mode === "magic") return 0xfde957; // Neo Saffron magic link
  if (mode === "reset") return 0xf2644e; // Neo Electric Coral recovery
  return 0x6d4aff; // Neo Electric Violet studio entry
}

/**
 * Bespoke Three.js Spatial Portal Gateway exclusive to /auth.
 * Renders concentric architectural vault aperture rings + orbital synapse light nodes
 * that physically respond to auth mode, form completion progress, pointer parallax,
 * and smoothly accelerate forward when the user unlocks their DawJang Studio.
 */
export const AuthGatewayCanvas: React.FC<AuthGatewayCanvasProps> = ({
  isDark,
  mode,
  progress,
  submitting,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ isDark, mode, progress, submitting });

  useEffect(() => {
    stateRef.current = { isDark, mode, progress, submitting };
  }, [isDark, mode, progress, submitting]);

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
    const height = Math.max(container.clientHeight, 480);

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
    const initBg = stateRef.current.isDark ? 0x120e1b : 0xfaf6ec;
    _currentBg.setHex(initBg);
    scene.background = _currentBg;
    const fog = new THREE.FogExp2(initBg, 0.034);
    scene.fog = fog;

    _currentAccent.setHex(getModeAccentHex(stateRef.current.mode));

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 90);
    camera.position.set(0, 0, 11.2);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfaf6ec, 0x1b1429, 0.96);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(8, 8, 10);
    scene.add(keyLight);

    const portalLight = new THREE.PointLight(
      getModeAccentHex(stateRef.current.mode),
      4.8,
      38
    );
    portalLight.position.set(0, 0, 2.5);
    scene.add(portalLight);

    const disposables: Array<{ dispose: () => void }> = [];

    // =========================================================================
    // 1. SEVEN CONCENTRIC NEO APERTURE RINGS RADIATING BEHIND THE CENTRAL MODAL
    // =========================================================================
    const vaultGroup = new THREE.Group();
    scene.add(vaultGroup);

    const ringCount = 7;
    const rings: Array<{
      group: THREE.Group;
      baseZ: number;
      baseRadius: number;
      spinSpeed: number;
      torusMat: THREE.MeshPhysicalMaterial;
      accentMat: THREE.MeshPhysicalMaterial;
    }> = [];

    for (let i = 0; i < ringCount; i++) {
      const rGroup = new THREE.Group();
      const baseRadius = 2.65 + i * 1.18;
      const baseZ = -i * 2.35 + 1.4;

      // Main Neo plum-anodized architectural torus ring
      const torusGeo = new THREE.TorusGeometry(baseRadius, 0.04 + (i % 2) * 0.016, 16, 84);
      const torusMat = new THREE.MeshPhysicalMaterial({
        color: stateRef.current.isDark ? 0x352754 : 0x261d38,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 0.85,
      });
      const torusMesh = new THREE.Mesh(torusGeo, torusMat);
      rGroup.add(torusMesh);

      // Luminous partial arc accent mounted on each ring
      const arcGeo = new THREE.TorusGeometry(
        baseRadius + 0.06,
        0.048,
        14,
        48,
        Math.PI * (0.45 + (i % 3) * 0.18)
      );
      const accentMat = new THREE.MeshPhysicalMaterial({
        color: _currentAccent.clone(),
        emissive: _currentAccent.clone(),
        emissiveIntensity: stateRef.current.isDark ? 0.55 : 0.22,
        metalness: 0.5,
        roughness: 0.18,
        clearcoat: 1.0,
      });
      const arcMesh = new THREE.Mesh(arcGeo, accentMat);
      arcMesh.rotation.z = i * 1.05;
      rGroup.add(arcMesh);

      // Four precision tick markers per ring
      const tickGeo = new THREE.BoxGeometry(0.18, 0.035, 0.08);
      for (let t = 0; t < 4; t++) {
        const ang = (t * Math.PI) / 2 + i * 0.35;
        const tick = new THREE.Mesh(tickGeo, torusMat);
        tick.position.set(
          Math.cos(ang) * baseRadius,
          Math.sin(ang) * baseRadius,
          0
        );
        tick.rotation.z = ang;
        rGroup.add(tick);
      }

      rGroup.position.z = baseZ;
      vaultGroup.add(rGroup);
      disposables.push(torusGeo, torusMat, arcGeo, accentMat, tickGeo);

      rings.push({
        group: rGroup,
        baseZ,
        baseRadius,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (0.14 + i * 0.035),
        torusMat,
        accentMat,
      });
    }

    // =========================================================================
    // 2. SPATIAL ORBITAL NEO PRISM STREAM (96 DRIFTING CRYSTAL NODES)
    // =========================================================================
    const starCount = 96;
    const starGeo = new THREE.OctahedronGeometry(0.095, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.58,
      roughness: 0.22,
    });
    const starMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
    starMesh.frustumCulled = false;
    scene.add(starMesh);
    disposables.push(starGeo, starMat);

    const starSeeds = Array.from({ length: starCount }, (_, i) => ({
      angle: i * 2.39996, // Golden angle phyllotaxis spiral
      radius: 2.3 + ((i * 7) % 19) * 0.58,
      z: -16 + (i / starCount) * 20,
      speedZ: 0.45 + (i % 5) * 0.22,
      spin: 0.35 + (i % 4) * 0.2,
      scale: 0.65 + (i % 4) * 0.28,
    }));

    const syncStarColors = (darkMode: boolean, accentHex: number) => {
      for (let i = 0; i < starCount; i++) {
        if (i % 3 === 0) _color.setHex(accentHex);
        else if (i % 3 === 1) _color.setHex(darkMode ? 0xd9fb52 : 0x6d4aff);
        else _color.setHex(darkMode ? 0xff755f : 0x1b1429);
        starMesh.setColorAt(i, _color);
      }
      if (starMesh.instanceColor) starMesh.instanceColor.needsUpdate = true;
    };
    syncStarColors(stateRef.current.isDark, getModeAccentHex(stateRef.current.mode));

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let targetPtrX = 0;
    let targetPtrY = 0;
    let smoothPtrX = 0;
    let smoothPtrY = 0;
    let smoothProgress = stateRef.current.progress;
    let smoothWarp = 0;
    let lastDark = stateRef.current.isDark;
    let lastMode = stateRef.current.mode;
    let inViewport = true;
    let elapsed = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetPtrX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      targetPtrY = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 320);
        const h = Math.max(Math.floor(entry.contentRect.height), 480);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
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
      const { isDark: darkNow, mode: modeNow, progress: progNow, submitting: subNow } =
        stateRef.current;

      const damp = 1 - Math.exp(-5.0 * dt);
      smoothPtrX += (targetPtrX - smoothPtrX) * damp;
      smoothPtrY += (targetPtrY - smoothPtrY) * damp;
      smoothProgress += (progNow - smoothProgress) * damp;
      smoothWarp += ((subNow ? 1 : 0) - smoothWarp) * damp;

      const speedBoost = 1 + smoothProgress * 0.65 + smoothWarp * 3.2;
      elapsed += dt * speedBoost;

      _targetBg.setHex(darkNow ? 0x120e1b : 0xfaf6ec);
      _currentBg.lerp(_targetBg, 1 - Math.exp(-6.0 * dt));
      fog.color.copy(_currentBg);

      const accentHex = getModeAccentHex(modeNow);
      _targetAccent.setHex(accentHex);
      _currentAccent.lerp(_targetAccent, 1 - Math.exp(-5.0 * dt));
      portalLight.color.copy(_currentAccent);

      if (darkNow !== lastDark || modeNow !== lastMode) {
        lastDark = darkNow;
        lastMode = modeNow;
        for (let i = 0; i < rings.length; i++) {
          rings[i].torusMat.color.setHex(darkNow ? 0x352754 : 0x261d38);
        }
        syncStarColors(darkNow, accentHex);
      }

      // Centered symmetrically behind the single central Neo modal
      vaultGroup.position.x = smoothPtrX * 0.55;
      vaultGroup.position.y = smoothPtrY * 0.4;
      vaultGroup.rotation.y = smoothPtrX * 0.16;
      vaultGroup.rotation.x = -smoothPtrY * 0.14;

      camera.position.x = smoothPtrX * 0.6;
      camera.position.y = smoothPtrY * 0.35;
      camera.position.z = 11.2 - smoothProgress * 0.95 - smoothWarp * 2.5;
      camera.lookAt(0, 0, -4);

      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        r.group.rotation.z = elapsed * r.spinSpeed + smoothProgress * (i % 2 === 0 ? 0.8 : -0.8);
        const expandScale = 1 + smoothProgress * 0.08 + Math.sin(elapsed * 0.6 + i) * 0.025;
        r.group.scale.setScalar(expandScale);
        r.accentMat.color.copy(_currentAccent);
        r.accentMat.emissive.copy(_currentAccent);
        r.accentMat.emissiveIntensity = (darkNow ? 0.55 : 0.28) + smoothProgress * 0.35;
      }

      for (let i = 0; i < starCount; i++) {
        const s = starSeeds[i];
        let zPos = s.z + elapsed * s.speedZ;
        zPos = (((zPos + 16) % 21) + 21) % 21 - 16;
        const ang = s.angle + elapsed * 0.08 * (i % 2 === 0 ? 1 : -1);
        _dummy.position.set(
          Math.cos(ang) * s.radius,
          Math.sin(ang) * s.radius,
          zPos
        );
        _dummy.rotation.set(elapsed * s.spin, elapsed * s.spin * 0.8, 0);
        _dummy.scale.setScalar(s.scale * (1 + smoothWarp * 0.45));
        _dummy.updateMatrix();
        starMesh.setMatrixAt(i, _dummy.matrix);
      }
      starMesh.instanceMatrix.needsUpdate = true;
    };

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
          const st = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (st === gl2.UNSIGNALED) {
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
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    if (!reducedMotion) {
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      resizeObserver.disconnect();
      io.disconnect();

      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none select-none overflow-hidden z-0"
    />
  );
};
