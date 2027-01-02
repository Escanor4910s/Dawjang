// src/gamification/mascot/DragonSculpt3DCanvas.tsx
// Canvas WebGL Three.js autonome pour le dragon sculpté DawJang :
// RoomEnvironment PBR, éclairage studio 3 points, suivi du regard, orbite 360° (Nid),
// réaction tactile au clic, pause hors écran et garde-fou WebGL logiciel (fenceSync).

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import {
  DragonSculpt3DRig,
  getStageCameraFraming,
} from "@/gamification/mascot/DragonSculpt3DRig";
import {
  getAuraFinishSpec,
  type DragonAuraFinishId,
} from "@/gamification/mascot/dragonCustomizationStore";
import {
  getStageManifest,
  type DragonEquipmentSlotId,
} from "@/gamification/mascot/dragonStageManifest";
import type { DragonStageNumber } from "@/gamification/tokens";
import type { DragonMood } from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

let cachedSoftwareGl: boolean | null = null;

function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === "undefined") return true;
  try {
    const probeCanvas = document.createElement("canvas");
    const gl =
      probeCanvas.getContext("webgl2") || probeCanvas.getContext("webgl");
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    cachedSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export interface DragonSculpt3DCanvasProps {
  stage: DragonStageNumber;
  ascension?: number;
  mood?: DragonMood;
  isSpeaking?: boolean;
  equippedSlots?: readonly DragonEquipmentSlotId[];
  highlightSlot?: DragonEquipmentSlotId | null;
  auraFinish?: DragonAuraFinishId;
  locked?: boolean;
  /** Progression normalisée [0..1] en XP au sein du stade courant */
  xpProgress?: number;
  lookX?: number;
  lookY?: number;
  trackGlobalPointer?: boolean;
  interactive?: boolean;
  orbitable?: boolean;
  burstNonce?: number;
  reducedMotion?: boolean;
  className?: string;
  onTap?: () => void;
  onContextLost?: () => void;
}

export const DragonSculpt3DCanvas: React.FC<DragonSculpt3DCanvasProps> = ({
  stage,
  ascension = 0,
  mood = "idle",
  isSpeaking = false,
  equippedSlots = [],
  highlightSlot = null,
  auraFinish = "emerald",
  locked = false,
  xpProgress,
  lookX = 0,
  lookY = 0,
  trackGlobalPointer = true,
  interactive = false,
  orbitable = false,
  burstNonce = 0,
  reducedMotion = false,
  className,
  onTap,
  onContextLost,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // Refs synchronisées sans jamais reconstruire le WebGLRenderer
  const liveRef = useRef({
    mood,
    isSpeaking,
    lookX,
    lookY,
    highlightSlot,
    xpProgress,
    reducedMotion,
    interactive,
    orbitable,
    onTap,
    onContextLost,
  });
  liveRef.current = {
    mood,
    isSpeaking,
    lookX,
    lookY,
    highlightSlot,
    xpProgress,
    reducedMotion,
    interactive,
    orbitable,
    onTap,
    onContextLost,
  };

  const rigRef = useRef<DragonSculpt3DRig | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const pointerLookRef = useRef({ x: 0, y: 0, active: false });
  const orbitRef = useRef({
    dragging: false,
    startX: 0,
    startY: 0,
    movedDist: 0,
    yawOffset: 0,
    pitchOffset: 0,
    lastDragEndAt: 0,
  });
  const tapBoostRef = useRef(0);

  // Déclenche une impulsion de célébration lorsque burstNonce s'incrémente
  useEffect(() => {
    if (burstNonce > 0) {
      tapBoostRef.current = 1.0;
    }
  }, [burstNonce]);

  // Synchronise les équipements 3D sans recréer la scène
  useEffect(() => {
    rigRef.current?.applyEquipment(equippedSlots, highlightSlot);
  }, [equippedSlots, highlightSlot]);

  // Synchronise la finition d'aura et la contre-lumière propre au stade en direct
  useEffect(() => {
    rigRef.current?.applyAuraFinish(auraFinish, locked);
    if (rimLightRef.current) {
      const stageRim = getStageManifest(stage).rimLightHex;
      const aura = getAuraFinishSpec(auraFinish);
      rimLightRef.current.color.set(
        auraFinish === "emerald" ? stageRim : aura.rimHex
      );
    }
  }, [auraFinish, locked, stage]);

  // Synchronise l'anneau XP 3D sans recréer le contexte WebGL
  useEffect(() => {
    if (typeof xpProgress === "number") {
      rigRef.current?.applyXpProgress(xpProgress);
    }
  }, [xpProgress]);

  // Initialisation unique du moteur WebGL (reconstruit uniquement si le stade / ascension / verrouillage change)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    const containerEl = containerRef.current;
    if (!mountEl || !containerEl) return;

    const isSoftwareGl = detectSoftwareGl();
    const manifest = getStageManifest(stage);
    const aura = getAuraFinishSpec(auraFinish);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      liveRef.current.onContextLost?.();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const domElement = renderer.domElement;
    domElement.style.width = "100%";
    domElement.style.height = "100%";
    domElement.style.display = "block";
    mountEl.innerHTML = "";
    mountEl.appendChild(domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const width = Math.max(120, mountEl.clientWidth || 240);
    const height = Math.max(120, mountEl.clientHeight || 240);
    const framing = getStageCameraFraming(stage);
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 40);
    camera.position.set(0, framing.cameraY, framing.distance);
    camera.lookAt(0, framing.lookAtY, 0);
    cameraRef.current = camera;
    renderer.setSize(width, height, false);

    // Éclairage studio 3 points calibré + boîte à lumière douce (RectAreaLight sur GPU)
    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x1e2b24, 1.0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(manifest.keyLightHex, 2.05);
    keyLight.position.set(2.6, 4.3, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2.4;
      keyLight.shadow.camera.right = 2.4;
      keyLight.shadow.camera.top = 2.8;
      keyLight.shadow.camera.bottom = -1.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;

      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xfff8eb, 1.35, 3.4, 2.4);
      softbox.position.set(-2.2, 3.0, 3.2);
      softbox.lookAt(0, 1.1, 0);
      scene.add(softbox);
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.72);
    fillLight.position.set(-3.2, 1.8, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(
      auraFinish === "emerald" ? manifest.rimLightHex : aura.rimHex,
      1.55
    );
    rimLight.position.set(-1.5, 2.6, -3.5);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // Assemblage du Dragon 3D sculpté
    const rig = new DragonSculpt3DRig({
      stage,
      ascension,
      equippedSlots,
      highlightSlot,
      auraFinish,
      locked,
      xpProgress: liveRef.current.xpProgress,
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      isSoftwareGl,
    });
    rig.root.position.set(0, 0, 0);
    scene.add(rig.root);
    rigRef.current = rig;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Gestion WebGL context lost
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      liveRef.current.onContextLost?.();
    };
    domElement.addEventListener("webglcontextlost", handleContextLost, false);

    // ResizeObserver propre
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(80, Math.round(entry.contentRect.width));
      const h = Math.max(80, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(mountEl);

    // Pause automatique hors écran ou onglet masqué
    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(containerEl);

    let disposed = false;
    let frameId = 0;
    let timeoutId = 0;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== "function") {
        timeoutId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const delta = clock.getDelta();
      const elapsed = clock.elapsedTime;

      if (isVisible && document.visibilityState !== "hidden") {
        const live = liveRef.current;

        // Décroissance douce du boost tactile
        if (tapBoostRef.current > 0) {
          tapBoostRef.current = Math.max(0, tapBoostRef.current - delta * 1.45);
        }

        // Retour élastique doux de l'orbite 360° après 2.8 s d'inactivité
        const orbit = orbitRef.current;
        if (
          !orbit.dragging &&
          (Math.abs(orbit.yawOffset) > 0.002 ||
            Math.abs(orbit.pitchOffset) > 0.002) &&
          performance.now() - orbit.lastDragEndAt > 2800
        ) {
          const safeDt = Math.min(delta, 0.05);
          orbit.yawOffset = THREE.MathUtils.damp(orbit.yawOffset, 0, 2.2, safeDt);
          orbit.pitchOffset = THREE.MathUtils.damp(
            orbit.pitchOffset,
            0,
            2.4,
            safeDt
          );
        }

        const effectiveLookX = pointerLookRef.current.active
          ? pointerLookRef.current.x
          : live.lookX;
        const effectiveLookY = pointerLookRef.current.active
          ? pointerLookRef.current.y
          : live.lookY;

        rig.update({
          elapsed,
          delta,
          mood: live.mood,
          isSpeaking: live.isSpeaking,
          lookX: effectiveLookX,
          lookY: effectiveLookY,
          orbitYawOffset: orbit.yawOffset,
          orbitPitchOffset: orbit.pitchOffset,
          tapBoost: tapBoostRef.current,
          highlightSlot: live.highlightSlot,
          xpProgress: live.xpProgress,
          reduced: live.reducedMotion,
        });

        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      resizeObserver.disconnect();
      io.disconnect();
      domElement.removeEventListener("webglcontextlost", handleContextLost);
      rig.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (domElement.parentNode === mountEl) {
        mountEl.removeChild(domElement);
      }
      rigRef.current = null;
      rimLightRef.current = null;
      cameraRef.current = null;
    };
    // Note: auraFinish, equippedSlots & highlightSlot are updated imperatively without tearing down WebGL
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, ascension, locked]);

  // Suivi du regard au pointeur sur la fenêtre pour un compagnon vivant
  useEffect(() => {
    if (!trackGlobalPointer || reducedMotion) return;
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.42;
      const normX = THREE.MathUtils.clamp((e.clientX - cx) / 280, -1, 1);
      const normY = THREE.MathUtils.clamp((e.clientY - cy) / 240, -1, 1);
      pointerLookRef.current = { x: normX, y: normY, active: true };
    };
    const handleLeaveWindow = () => {
      pointerLookRef.current = { x: 0, y: 0, active: false };
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", handleLeaveWindow);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", handleLeaveWindow);
    };
  }, [trackGlobalPointer, reducedMotion]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitable && !interactive) return;
    orbitRef.current.dragging = true;
    orbitRef.current.startX = e.clientX;
    orbitRef.current.startY = e.clientY;
    orbitRef.current.movedDist = 0;
    if (orbitable) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const orbit = orbitRef.current;
    if (!orbit.dragging) return;
    const dx = e.clientX - orbit.startX;
    const dy = e.clientY - orbit.startY;
    orbit.movedDist += Math.hypot(dx, dy);
    if (orbitable) {
      orbit.yawOffset += dx * 0.012;
      orbit.pitchOffset = THREE.MathUtils.clamp(
        orbit.pitchOffset + dy * 0.005,
        -0.3,
        0.3
      );
    }
    orbit.startX = e.clientX;
    orbit.startY = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const orbit = orbitRef.current;
    if (!orbit.dragging) return;
    orbit.dragging = false;
    orbit.lastDragEndAt = performance.now();
    if (orbitable && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    // Si le geste était un tap court (< 10px), on déclenche la réaction tactile de caresse
    if (orbit.movedDist < 10 && interactive) {
      tapBoostRef.current = 1.0;
      liveRef.current.onTap?.();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      tapBoostRef.current = 1.0;
      liveRef.current.onTap?.();
    }
  };

  return (
    <div
      ref={containerRef}
      data-dragon-viewport="sculpt-3d"
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `Interagir avec ${getStageManifest(stage).name}`
          : undefined
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative h-full w-full select-none",
        orbitable
          ? "cursor-grab active:cursor-grabbing touch-none"
          : interactive
          ? "cursor-pointer"
          : "pointer-events-none",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 focus-visible:rounded-2xl",
        className
      )}
    >
      <div ref={canvasMountRef} className="h-full w-full" />
    </div>
  );
};

export default DragonSculpt3DCanvas;
