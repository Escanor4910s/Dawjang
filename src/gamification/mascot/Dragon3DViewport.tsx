// src/gamification/mascot/Dragon3DViewport.tsx
// Viewport unifié 3D WebGL (si .glb présent dans public/models/) + 2.5D Parallaxe transparent synchronisé.

import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  DRAGON_EQUIPMENT_SLOTS,
  getStageManifest,
  type DragonEquipmentSlotId,
} from "@/gamification/mascot/dragonStageManifest";
import type { Dragon3DAction } from "@/gamification/mascot/dragon3dHelpers";
import { MOTION_SPRINGS, type DragonStageNumber } from "@/gamification/tokens";
import { cn } from "@/lib/utils";

export type { Dragon3DAction };

const LazyDragon3DCanvas = lazy(
  () => import("@/gamification/mascot/Dragon3DCanvas")
);

/** Cache module-level pour éviter de relancer des sondes HEAD 404 répétées à chaque clic d'onglet/stade. */
const glbAvailabilityCache = new Map<string, boolean>();

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: {
    fallback: React.ReactNode;
    onError: () => void;
    children: React.ReactNode;
  }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function resolve25DPoseMotion(action: Dragon3DAction, reduced: boolean) {
  if (reduced) return undefined;
  switch (action) {
    case "roar":
      return {
        y: [0, -10, -2, -8, 0],
        scale: [1, 1.07, 1.02, 1.05, 1],
        rotate: [0, -2.5, 2.5, -1.5, 0],
      };
    case "celebrate":
      return {
        y: [0, -14, 0, -9, 0],
        scale: [1, 1.06, 0.98, 1.04, 1],
        rotate: [0, 3, -3, 2, 0],
      };
    case "focus":
      return {
        y: [0, -3, 0],
        scale: [1, 1.02, 1],
      };
    case "sleep":
      return {
        y: [2, 6, 2],
        scale: [0.98, 0.96, 0.98],
      };
    default:
      return {
        y: [0, -6, 0],
      };
  }
}

function resolve25DPoseDuration(action: Dragon3DAction): number {
  switch (action) {
    case "roar":
      return 1.3;
    case "celebrate":
      return 1.4;
    case "focus":
      return 2.6;
    case "sleep":
      return 4.8;
    default:
      return 4.2;
  }
}

/**
 * Fallback 2.5D unifié : utilise STRICTEMENT le même portrait PNG transparent que l'Arbre d'évolution
 * (zéro contradiction personnage) avec parallaxe 3D fluide au curseur et poses animées.
 */
const Unified25DStageFallback: React.FC<{
  stage: DragonStageNumber;
  ascension: number;
  action: Dragon3DAction;
  locked: boolean;
  highlightSlot?: DragonEquipmentSlotId | null;
}> = ({ stage, ascension, action, locked, highlightSlot }) => {
  const reduced = Boolean(useReducedMotion());
  const manifest = getStageManifest(stage);
  const highlightedSpec = highlightSlot
    ? DRAGON_EQUIPMENT_SLOTS.find((s) => s.id === highlightSlot)
    : null;
  const auraHex = highlightedSpec?.accentHex ?? manifest.ambientGlowHex;

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rotateY = useSpring(
    useTransform(px, [-0.5, 0.5], [-10, 10]),
    MOTION_SPRINGS.snappy
  );
  const rotateX = useSpring(
    useTransform(py, [-0.5, 0.5], [8, -8]),
    MOTION_SPRINGS.snappy
  );

  const crystalCount = Math.min(ascension, 8);

  return (
    <div
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        px.set((e.clientX - r.left) / r.width - 0.5);
        py.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        px.set(0);
        py.set(0);
      }}
      data-dragon-viewport="2.5d"
      className="relative flex h-full w-full items-center justify-center"
      style={{ perspective: 900 }}
    >
      <motion.div
        key={`${stage}-${action}`}
        style={
          reduced
            ? undefined
            : { rotateX, rotateY, transformStyle: "preserve-3d" }
        }
        animate={resolve25DPoseMotion(action, reduced)}
        transition={{
          duration: resolve25DPoseDuration(action),
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="relative flex h-[236px] w-[236px] items-center justify-center sm:h-[272px] sm:w-[272px]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-4 rounded-full opacity-60 blur-2xl transition-colors duration-500"
          style={{
            background: `radial-gradient(circle, ${auraHex}88 0%, transparent 70%)`,
          }}
        />

        <img
          src={manifest.portraitUrl}
          alt={manifest.name}
          draggable={false}
          className={cn(
            "relative z-10 h-full w-full object-contain drop-shadow-[0_24px_38px_rgba(0,0,0,0.72)] transition-[filter,transform] duration-300",
            locked && "grayscale brightness-75 opacity-60",
            highlightSlot && "scale-[1.04]"
          )}
        />

        {crystalCount > 0 && !reduced && (
          <motion.div
            aria-hidden="true"
            animate={{ rotate: 360 }}
            transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
            className="pointer-events-none absolute inset-0 z-20"
          >
            {Array.from({ length: crystalCount }, (_, i) => {
              const a = (i / crystalCount) * Math.PI * 2;
              return (
                <span
                  key={i}
                  style={{
                    left: `${50 + Math.cos(a) * 47}%`,
                    top: `${50 + Math.sin(a) * 47}%`,
                  }}
                  className="absolute -ml-1.5 -mt-1.5 h-3 w-3 rotate-45 rounded-[2px] border border-emerald-950/60 bg-amber-300 shadow-[0_0_12px_rgba(245,189,65,0.85)]"
                />
              );
            })}
          </motion.div>
        )}
      </motion.div>
    </div>
  );
};

export interface Dragon3DViewportProps {
  stage: DragonStageNumber;
  ascension?: number;
  action?: Dragon3DAction;
  equippedSlots: readonly DragonEquipmentSlotId[];
  highlightSlot?: DragonEquipmentSlotId | null;
  locked?: boolean;
  onModeChange?: (mode: "3d" | "2.5d") => void;
  className?: string;
}

export const Dragon3DViewport: React.FC<Dragon3DViewportProps> = ({
  stage,
  ascension = 0,
  action = "idle",
  equippedSlots,
  highlightSlot = null,
  locked = false,
  onModeChange,
  className,
}) => {
  const manifest = getStageManifest(stage);
  const reduced = Boolean(useReducedMotion());
  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;

  const [probeState, setProbeState] = useState<{
    url: string;
    available: boolean;
  }>(() => ({
    url: manifest.modelUrl,
    available: glbAvailabilityCache.get(manifest.modelUrl) ?? false,
  }));
  const [failedModelUrls, setFailedModelUrls] = useState<Set<string>>(
    () => new Set()
  );
  const [webglContextLost, setWebglContextLost] = useState<boolean>(false);

  // Sonde la présence du .glb une seule fois par URL (cache module-level)
  useEffect(() => {
    const url = manifest.modelUrl;
    if (glbAvailabilityCache.has(url)) {
      const cached = Boolean(glbAvailabilityCache.get(url));
      setProbeState({ url, available: cached });
      onModeChangeRef.current?.(
        cached && !reduced && !webglContextLost ? "3d" : "2.5d"
      );
      return;
    }

    if (typeof fetch === "undefined") {
      glbAvailabilityCache.set(url, false);
      setProbeState({ url, available: false });
      onModeChangeRef.current?.("2.5d");
      return;
    }

    const controller = new AbortController();
    fetch(url, { method: "HEAD", signal: controller.signal })
      .then((res) => {
        const ct = res.headers.get("content-type") || "";
        const available = res.ok && !ct.includes("text/html");
        glbAvailabilityCache.set(url, available);
        setProbeState({ url, available });
        onModeChangeRef.current?.(
          available && !reduced && !webglContextLost ? "3d" : "2.5d"
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          glbAvailabilityCache.set(url, false);
          setProbeState({ url, available: false });
          onModeChangeRef.current?.("2.5d");
        }
      });

    return () => {
      controller.abort();
    };
  }, [manifest.modelUrl, reduced, webglContextLost]);

  const fallbackNode = (
    <Unified25DStageFallback
      stage={stage}
      ascension={ascension}
      action={action}
      locked={locked}
      highlightSlot={highlightSlot}
    />
  );

  const hasCurrentGlb =
    probeState.url === manifest.modelUrl && probeState.available;
  const show3D =
    hasCurrentGlb &&
    !reduced &&
    !webglContextLost &&
    !failedModelUrls.has(manifest.modelUrl);

  return (
    <div className={cn("relative h-full w-full select-none", className)}>
      {show3D ? (
        <WebGLErrorBoundary
          key={manifest.modelUrl}
          fallback={fallbackNode}
          onError={() => {
            setFailedModelUrls((prev) => new Set(prev).add(manifest.modelUrl));
            onModeChangeRef.current?.("2.5d");
          }}
        >
          <Suspense fallback={fallbackNode}>
            <LazyDragon3DCanvas
              stage={stage}
              ascension={ascension}
              action={action}
              equippedSlots={equippedSlots}
              highlightSlot={highlightSlot}
              locked={locked}
              onContextLost={() => {
                setWebglContextLost(true);
                onModeChangeRef.current?.("2.5d");
              }}
            />
          </Suspense>
        </WebGLErrorBoundary>
      ) : (
        fallbackNode
      )}
    </div>
  );
};

export default Dragon3DViewport;
