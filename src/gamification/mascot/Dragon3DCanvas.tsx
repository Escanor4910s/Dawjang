// src/gamification/mascot/Dragon3DCanvas.tsx
// Moteur WebGL 3D lazy-loaded (React Three Fiber v8 + drei v9 + Draco auto-hébergé + Lightformer local CSP-safe).

import React, { Suspense, memo, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Float,
  Lightformer,
  OrbitControls,
  Sparkles,
  useAnimations,
  useGLTF,
} from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  DRAGON_EQUIPMENT_SLOTS,
  getStageManifest,
  type DragonEquipmentSlotId,
} from "@/gamification/mascot/dragonStageManifest";
import {
  DRAGON_DRACO_DECODER_PATH,
  resolveAnimationClipName,
  type Dragon3DAction,
} from "@/gamification/mascot/dragon3dHelpers";
import type { DragonStageNumber } from "@/gamification/tokens";
import { cn } from "@/lib/utils";

/** Synchronise la distance de caméra lors d'un changement de stade sans gêner l'orbite manuelle. */
const StageCameraRig: React.FC<{ stage: DragonStageNumber; distance: number }> = ({
  stage,
  distance,
}) => {
  const camera = useThree((s) => s.camera);
  const controls = useThree(
    (s) => s.controls as { target?: THREE.Vector3; update?: () => void } | null
  );

  useEffect(() => {
    camera.position.set(0, 0.55, distance);
    if (controls?.target) {
      controls.target.set(0, 0, 0);
      controls.update?.();
    } else {
      camera.lookAt(0, 0, 0);
    }
    camera.updateProjectionMatrix();
  }, [stage, distance, camera, controls]);

  return null;
};

/** Environnement IBL 100 % local mémoïsé (ne recalcule la cubemap que lorsque les couleurs de stade changent). */
const StudioEnvironment = memo<{
  keyLightHex: string;
  rimLightHex: string;
  ambientGlowHex: string;
}>(({ keyLightHex, rimLightHex, ambientGlowHex }) => (
  <Environment resolution={256}>
    <Lightformer
      form="rect"
      intensity={2.2}
      color={keyLightHex}
      position={[0, 4.5, 3]}
      scale={[8, 2.5, 1]}
      target={[0, 0, 0]}
    />
    <Lightformer
      form="ring"
      intensity={2.4}
      color={rimLightHex}
      position={[-4, 2.5, -3.5]}
      scale={3.5}
      target={[0, 0, 0]}
    />
    <Lightformer
      form="circle"
      intensity={1.1}
      color={ambientGlowHex}
      position={[3.5, -1.5, 2]}
      scale={4}
      target={[0, 0, 0]}
    />
  </Environment>
));
StudioEnvironment.displayName = "StudioEnvironment";

interface RiggedDragonMeshProps {
  modelUrl: string;
  scale: number;
  action: Dragon3DAction;
  equippedSlots: readonly DragonEquipmentSlotId[];
  ascension: number;
  rimHex: string;
}

const RiggedDragonMesh: React.FC<RiggedDragonMeshProps> = ({
  modelUrl,
  scale,
  action,
  equippedSlots,
  ascension,
  rimHex,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(modelUrl, DRAGON_DRACO_DECODER_PATH);
  const clonedScene = useMemo(() => SkeletonUtils.clone(scene), [scene]);
  const { actions, names } = useAnimations(animations, groupRef);

  // Active/désactive les vrais meshes d'équipement intégrés au .glb Blender
  useEffect(() => {
    const equippedSet = new Set(equippedSlots);
    clonedScene.traverse((obj) => {
      const slotMatch = DRAGON_EQUIPMENT_SLOTS.find(
        (s) => s.glbNodeName === obj.name
      );
      if (slotMatch) {
        obj.visible = equippedSet.has(slotMatch.id);
      }
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }, [clonedScene, equippedSlots]);

  // Blending fluide entre clips d'animation squelettique (0.35s crossfade)
  useEffect(() => {
    const targetName = resolveAnimationClipName(names, action);
    if (!targetName) return;
    const clip = actions[targetName];
    if (!clip) return;
    clip.reset().fadeIn(0.35).play();
    return () => {
      clip.fadeOut(0.3);
    };
  }, [action, actions, names]);

  // Respiration organique subtile & suivi doux du curseur
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const safeDelta = Math.min(delta, 0.05);
    const targetY = state.pointer.x * 0.28;
    const targetX = -state.pointer.y * 0.1;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetY,
      Math.min(1, safeDelta * 3.5)
    );
    groupRef.current.rotation.x = THREE.MathUtils.lerp(
      groupRef.current.rotation.x,
      targetX,
      Math.min(1, safeDelta * 3.5)
    );
  });

  const crystalCount = Math.min(ascension, 8);

  return (
    <group ref={groupRef}>
      <Float speed={1.6} rotationIntensity={0.08} floatIntensity={0.14}>
        <primitive object={clonedScene} scale={scale} position={[0, -1, 0]} />
      </Float>

      {crystalCount > 0 && (
        <AscensionOrbit3D count={crystalCount} color={rimHex} />
      )}
    </group>
  );
};

const AscensionOrbit3D: React.FC<{ count: number; color: string }> = ({
  count,
  color,
}) => {
  const ringRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ringRef.current) {
      ringRef.current.rotation.y += Math.min(delta, 0.05) * 0.45;
    }
  });

  return (
    <group ref={ringRef} position={[0, 0.35, 0]}>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[
              Math.cos(a) * 1.65,
              Math.sin(a * 2) * 0.14,
              Math.sin(a) * 1.65,
            ]}
          >
            <octahedronGeometry args={[0.11, 0]} />
            <meshStandardMaterial
              color="#FFE082"
              emissive={color}
              emissiveIntensity={1.2}
              metalness={0.85}
              roughness={0.18}
            />
          </mesh>
        );
      })}
    </group>
  );
};

export interface Dragon3DCanvasProps {
  stage: DragonStageNumber;
  ascension: number;
  action: Dragon3DAction;
  equippedSlots: readonly DragonEquipmentSlotId[];
  highlightSlot: DragonEquipmentSlotId | null;
  locked: boolean;
  onContextLost?: () => void;
}

const Dragon3DCanvas: React.FC<Dragon3DCanvasProps> = ({
  stage,
  ascension,
  action,
  equippedSlots,
  highlightSlot,
  locked,
  onContextLost,
}) => {
  const manifest = getStageManifest(stage);
  const highlightedSpec = highlightSlot
    ? DRAGON_EQUIPMENT_SLOTS.find((s) => s.id === highlightSlot)
    : null;
  const cleanupContextRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupContextRef.current?.();
      cleanupContextRef.current = null;
    };
  }, []);

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ position: [0, 0.55, manifest.cameraDistance], fov: 36 }}
      gl={{
        antialias: true,
        alpha: true,
        toneMapping: THREE.ACESFilmicToneMapping,
      }}
      onCreated={({ gl }) => {
        cleanupContextRef.current?.();
        const canvasEl = gl.domElement;
        const handleLost = (ev: Event) => {
          ev.preventDefault();
          onContextLost?.();
        };
        canvasEl.addEventListener("webglcontextlost", handleLost, false);
        cleanupContextRef.current = () => {
          canvasEl.removeEventListener("webglcontextlost", handleLost, false);
        };
      }}
      className={cn("h-full w-full", locked && "grayscale opacity-60")}
    >
      <StageCameraRig stage={stage} distance={manifest.cameraDistance} />

      {/* Éclairage studio 3 points dynamique par stade */}
      <ambientLight intensity={0.45} />
      <directionalLight
        position={[3.5, 5.5, 4]}
        intensity={2.1}
        color={manifest.keyLightHex}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <spotLight
        position={[-4, 3.2, -3.5]}
        intensity={2.8}
        angle={0.55}
        penumbra={0.8}
        color={manifest.rimLightHex}
      />
      <pointLight
        position={[0, -1.2, 2]}
        intensity={highlightedSpec ? 2.4 : 0.9}
        color={highlightedSpec?.accentHex ?? manifest.ambientGlowHex}
      />

      <StudioEnvironment
        keyLightHex={manifest.keyLightHex}
        rimLightHex={manifest.rimLightHex}
        ambientGlowHex={manifest.ambientGlowHex}
      />

      <Suspense fallback={null}>
        <RiggedDragonMesh
          modelUrl={manifest.modelUrl}
          scale={manifest.modelScale}
          action={action}
          equippedSlots={equippedSlots}
          ascension={ascension}
          rimHex={manifest.rimLightHex}
        />
      </Suspense>

      <Sparkles
        count={28}
        scale={[3.4, 2.8, 2.2]}
        size={2.2}
        speed={0.35}
        color={manifest.rimLightHex}
        opacity={0.75}
      />

      <ContactShadows
        key={`shadows-s${stage}`}
        frames={1}
        position={[0, -1.02, 0]}
        opacity={0.55}
        scale={5.2}
        blur={2.2}
        far={3}
      />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom={false}
        minPolarAngle={Math.PI / 2.6}
        maxPolarAngle={Math.PI / 1.9}
        rotateSpeed={0.65}
      />
    </Canvas>
  );
};

export default Dragon3DCanvas;
