import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

interface PricingPrismCanvasProps {
  isDark: boolean;
  billing: "monthly" | "semester";
  hoveredTier: "gratuit" | "taoiste" | "napoleon" | null;
}

const _color = new THREE.Color();
const _targetBg = new THREE.Color();
const _currentBg = new THREE.Color();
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

/**
 * Bespoke Three.js architectural stage exclusive to /tarifs.
 * Renders a calm, Stripe/Linear-grade architectural horizon lattice paired with three
 * sculpted multi-part crystal monoliths (Initié / Taoïste / Napoléon) that physically
 * elevate, illuminate, and orbit in response to billing mode and hovered tier.
 */
export const PricingPrismCanvas: React.FC<PricingPrismCanvasProps> = ({
  isDark,
  billing,
  hoveredTier,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    isDark,
    billing,
    hoveredTier,
  });

  useEffect(() => {
    stateRef.current = { isDark, billing, hoveredTier };
  }, [isDark, billing, hoveredTier]);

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
    const height = Math.max(container.clientHeight, 360);

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2)
    );
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialBg = stateRef.current.isDark ? 0x120e1b : 0xfaf6ec;
    _currentBg.setHex(initialBg);
    scene.background = _currentBg;
    const fog = new THREE.FogExp2(initialBg, 0.04);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 2.2, 12.6);
    camera.lookAt(0, 0.2, 0);

    // Studio Environment Reflections for crisp Neo architectural monoliths
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // 3-Point Neo Studio Lighting Rig (Violet · Acid Lime · Electric Coral)
    const hemi = new THREE.HemisphereLight(0xfaf6ec, 0x1b1429, 0.98);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(7, 11, 9);
    scene.add(keyLight);

    const accentLightA = new THREE.PointLight(0x6d4aff, 3.8, 30);
    accentLightA.position.set(-5.5, 3.5, 4.5);
    scene.add(accentLightA);

    const accentLightB = new THREE.PointLight(0xd9fb52, 2.8, 28);
    accentLightB.position.set(5.5, 2.4, 4.2);
    scene.add(accentLightB);

    const accentLightC = new THREE.PointLight(0xf2644e, 2.6, 26);
    accentLightC.position.set(0, -1.8, 5.5);
    scene.add(accentLightC);

    const disposables: Array<{ dispose: () => void }> = [];

    // =========================================================================
    // 1. ARCHITECTURAL PERSPECTIVE GRID & FINE CAUSTIC HORIZON WAVE
    // =========================================================================
    const gridGeo = new THREE.PlaneGeometry(46, 30, 56, 34);
    gridGeo.rotateX(-Math.PI / 2);
    const gridBaseY = new Float32Array(gridGeo.attributes.position.count);
    const gridMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.isDark ? 0x453572 : 0xcfc4b8,
      wireframe: true,
      transparent: true,
      opacity: stateRef.current.isDark ? 0.3 : 0.52,
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    gridMesh.position.set(0, -3.1, -3.2);
    scene.add(gridMesh);
    disposables.push(gridGeo, gridMat);

    // =========================================================================
    // 2. THREE COMPOSITE SCULPTED MONOLITHS (INITIÉ · TAOÏSTE · NAPOLÉON)
    // =========================================================================
    const buildMonolith = (
      x: number,
      baseHeight: number,
      primaryHex: number,
      trimHex: number,
      tierId: "gratuit" | "taoiste" | "napoleon"
    ) => {
      const group = new THREE.Group();
      group.position.set(x, -0.35, -1.6);

      // Part 1 — Beveled Faceted Hexagonal Crystal Column (Primary Silhouette)
      const coreGeo = new THREE.CylinderGeometry(0.68, 0.82, baseHeight, 6, 1);
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: primaryHex,
        metalness: 0.58,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0.88,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      group.add(coreMesh);

      // Part 2 — Precision Equatorial Metallic Collar Ring (Secondary Read)
      const collarGeo = new THREE.TorusGeometry(1.12, 0.055, 16, 48);
      const collarMat = new THREE.MeshPhysicalMaterial({
        color: trimHex,
        metalness: 0.9,
        roughness: 0.18,
        clearcoat: 0.8,
      });
      const collarMesh = new THREE.Mesh(collarGeo, collarMat);
      collarMesh.rotation.x = Math.PI * 0.42;
      group.add(collarMesh);

      // Part 3 — Floating Faceted Crown Cap (Accent Detail)
      const crownGeo = new THREE.OctahedronGeometry(0.36, 0);
      const crownMat = new THREE.MeshPhysicalMaterial({
        color: trimHex,
        metalness: 0.72,
        roughness: 0.14,
        clearcoat: 1.0,
      });
      const crownMesh = new THREE.Mesh(crownGeo, crownMat);
      crownMesh.position.y = baseHeight * 0.5 + 0.62;
      group.add(crownMesh);

      // Part 4 — Grounded Shadow Pedestal Ring
      const baseRingGeo = new THREE.RingGeometry(0.95, 1.08, 48);
      baseRingGeo.rotateX(-Math.PI / 2);
      const baseRingMat = new THREE.MeshBasicMaterial({
        color: trimHex,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });
      const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
      baseRing.position.y = -baseHeight * 0.5 - 0.35;
      group.add(baseRing);

      disposables.push(
        coreGeo,
        coreMat,
        collarGeo,
        collarMat,
        crownGeo,
        crownMat,
        baseRingGeo,
        baseRingMat
      );
      scene.add(group);

      return {
        tierId,
        group,
        baseX: x,
        baseHeight,
        collarMesh,
        crownMesh,
        coreMat,
        baseRingMat,
        currentLift: 0,
      };
    };

    const monoliths = [
      buildMonolith(-5.4, 2.2, 0x564f64, 0xcfc2ff, "gratuit"),
      buildMonolith(0.0, 3.2, 0x6d4aff, 0xd9fb52, "taoiste"),
      buildMonolith(5.4, 2.7, 0x1b1429, 0xf2644e, "napoleon"),
    ];

    // =========================================================================
    // 3. FLOATING PRECISION ARCHITECTURAL DOTS (INSTANCED MICRO-NODES)
    // =========================================================================
    const nodeCount = 64;
    const nodeGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.65,
      roughness: 0.25,
    });
    const nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    nodeMesh.frustumCulled = false;
    scene.add(nodeMesh);
    disposables.push(nodeGeo, nodeMat);

    const nodeSeeds = Array.from({ length: nodeCount }, (_, i) => ({
      x: ((i % 16) / 15 - 0.5) * 22 + Math.sin(i * 4.7) * 0.6,
      y: (Math.floor(i / 16) / 3 - 0.45) * 7.5 + Math.cos(i * 3.1) * 0.4,
      z: -8.5 + ((i * 1.618) % 1) * 8.0,
      speed: 0.35 + (i % 5) * 0.14,
      phase: i * 0.62,
      kind: i % 3,
    }));

    const syncNodeColors = (darkMode: boolean) => {
      for (let i = 0; i < nodeCount; i++) {
        const k = nodeSeeds[i].kind;
        if (k === 0) _color.setHex(darkMode ? 0x8566ff : 0x6d4aff);
        else if (k === 1) _color.setHex(0xd9fb52);
        else _color.setHex(darkMode ? 0xff755f : 0xf2644e);
        nodeMesh.setColorAt(i, _color);
      }
      if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
    };
    syncNodeColors(stateRef.current.isDark);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let targetPtrX = 0;
    let targetPtrY = 0;
    let smoothPtrX = 0;
    let smoothPtrY = 0;
    let smoothSemester = stateRef.current.billing === "semester" ? 1 : 0;
    let lastDark = stateRef.current.isDark;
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
        const h = Math.max(Math.floor(entry.contentRect.height), 360);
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
      elapsed += dt;
      const { isDark: darkNow, billing: billNow, hoveredTier: hoverNow } =
        stateRef.current;

      const damp = 1 - Math.exp(-5.0 * dt);
      smoothPtrX += (targetPtrX - smoothPtrX) * damp;
      smoothPtrY += (targetPtrY - smoothPtrY) * damp;
      smoothSemester += ((billNow === "semester" ? 1 : 0) - smoothSemester) * damp;

      // Smooth Light / Dark Neo background & fog transition
      _targetBg.setHex(darkNow ? 0x120e1b : 0xfaf6ec);
      _currentBg.lerp(_targetBg, 1 - Math.exp(-6.0 * dt));
      fog.color.copy(_currentBg);

      if (darkNow !== lastDark) {
        lastDark = darkNow;
        gridMat.color.setHex(darkNow ? 0x453572 : 0xcfc4b8);
        gridMat.opacity = darkNow ? 0.3 : 0.52;
        syncNodeColors(darkNow);
      }

      // Gentle camera dolly parallax
      camera.position.x = smoothPtrX * 1.15;
      camera.position.y = 2.1 + smoothPtrY * 0.55;
      camera.lookAt(0, 0.1, -1.6);

      // Subtle architectural grid swell
      const gPos = gridGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < gPos.count; i++) {
        const gx = gPos.getX(i);
        const gz = gPos.getZ(i);
        const yVal =
          gridBaseY[i] +
          Math.sin(gx * 0.24 + elapsed * 0.65) * 0.18 +
          Math.cos(gz * 0.28 - elapsed * 0.52) * 0.16;
        gPos.setY(i, yVal);
      }
      gPos.needsUpdate = true;

      // Animate the 3 Tier Monoliths (responding to billing & hovered tier!)
      const spreadFactor = Math.min(Math.max(camera.aspect * 0.72, 0.62), 1.15);
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const isHovered = hoverNow === m.tierId;
        const targetLift =
          (isHovered ? 0.72 : 0) +
          (m.tierId === "taoiste" ? 0.24 + smoothSemester * 0.28 : 0) +
          (m.tierId === "napoleon" ? smoothSemester * 0.36 : 0);

        m.currentLift += (targetLift - m.currentLift) * damp;
        m.group.position.x = m.baseX * spreadFactor;
        m.group.position.y =
          -0.4 +
          m.currentLift +
          Math.sin(elapsed * 0.9 + i * 2.1) * 0.16;
        m.group.rotation.y =
          elapsed * (isHovered ? 0.72 : 0.24) + i * 0.9 + smoothSemester * 0.55;

        m.collarMesh.rotation.z = elapsed * (i % 2 === 0 ? 0.5 : -0.5);
        m.collarMesh.rotation.x = Math.PI * 0.42 + Math.sin(elapsed * 0.7 + i) * 0.18;

        m.crownMesh.position.y =
          m.baseHeight * 0.5 +
          0.6 +
          Math.sin(elapsed * 1.5 + i * 1.4) * 0.12 +
          (isHovered ? 0.18 : 0);
        m.crownMesh.rotation.y = -elapsed * 0.9;
        m.crownMesh.rotation.x = elapsed * 0.55;

        m.baseRingMat.opacity = isHovered ? 0.75 : 0.3;
      }

      // Animate floating architectural precision nodes
      for (let i = 0; i < nodeCount; i++) {
        const n = nodeSeeds[i];
        _dummy.position.set(
          n.x + smoothPtrX * 0.45,
          n.y + Math.sin(elapsed * n.speed + n.phase) * 0.32,
          n.z
        );
        _dummy.rotation.set(
          elapsed * 0.4 + n.phase,
          elapsed * 0.55 + n.phase,
          0
        );
        const s = 0.8 + Math.sin(elapsed * 1.2 + n.phase) * 0.25;
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        nodeMesh.setMatrixAt(i, _dummy.matrix);
      }
      nodeMesh.instanceMatrix.needsUpdate = true;

      accentLightA.position.x = -5.5 + smoothPtrX * 3.0;
      accentLightB.position.x = 5.5 + smoothPtrX * 2.5;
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
      className="absolute inset-0 w-full h-full pointer-events-none select-none overflow-hidden"
    />
  );
};
