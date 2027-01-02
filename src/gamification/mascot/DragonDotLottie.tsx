// src/gamification/mascot/DragonDotLottie.tsx
// Moteur Mascotte 100 % gratuit dotLottie (ThorVG WASM local, MIT, zéro filigrane, zéro GSAP) :
// - WASM auto-hébergé (/lottie/dotlottie-player.wasm) compatible CSP strict & PWA hors-ligne
// - State Machine prioritaire (DragonSM) avec fallback clipId + freeze/unfreeze sans gel définitif
// - Nettoyage strict des listeners, gestion des instances déjà chargées (StrictMode) et reset sur changement de src
// - Mode "micro" (0 instance WASM pour pastilles 24-36 px) et différenciation visuelle des 5 stades

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  DotLottieReact,
  setWasmUrl,
  type DotLottie,
} from "@lottiefiles/dotlottie-react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import {
  DRAGON_DOTLOTTIE_SRC,
  DRAGON_STATE_MACHINE_ID,
  MOOD_TO_CLIP_ID,
  MOOD_TO_SM_INDEX,
  STAGE_TO_THEME_ID,
  getStagePosterSrc,
  normalizeMoodToDotLottie,
} from "@/gamification/mascot/dotLottieManifest";
import { MOTION_SPRINGS, type DragonStageNumber } from "@/gamification/tokens";
import { cn } from "@/lib/utils";

export const DRAGON_WASM_PATH = "/lottie/dotlottie-player.wasm";
export const DRAGON_WASM_URL = `${DRAGON_WASM_PATH}?v=0.86.0`;

// Configure le WASM auto-hébergé une seule fois (zéro appel CDN jsdelivr/unpkg bloqué par la CSP)
let wasmConfigured = false;
if (!wasmConfigured && typeof window !== "undefined") {
  wasmConfigured = true;
  try {
    setWasmUrl(DRAGON_WASM_URL);
  } catch {
    // Ignore en environnement de test sans runtime WASM
  }
}

export interface DragonDotLottieProps {
  stage: DragonStageNumber;
  ascension?: number;
  mood?: string;
  isSpeaking?: boolean;
  burstNonce?: number;
  src?: string;
  /** `micro` évite d'instancier WASM dans les icônes 24-36px (sidebar / header) */
  renderMode?: "full" | "micro";
  interactive?: boolean;
  locked?: boolean;
  fallbackPosterSrc?: string;
  className?: string;
  onTap?: () => void;
}

const LOOPING_MOODS = new Set(["idle", "focus", "forging", "streak", "resting"]);

const STAGE_AURA_STYLE: Record<
  DragonStageNumber,
  { glow: string; badge: string | null }
> = {
  1: { glow: "transparent", badge: null },
  2: { glow: "rgba(227, 107, 66, 0.20)", badge: null },
  3: { glow: "rgba(245, 189, 65, 0.24)", badge: null },
  4: { glow: "rgba(217, 107, 67, 0.28)", badge: "IV" },
  5: { glow: "rgba(245, 189, 65, 0.36)", badge: "V" },
};

export const DragonDotLottie: React.FC<DragonDotLottieProps> = ({
  stage,
  ascension = 0,
  mood = "idle",
  isSpeaking = false,
  burstNonce = 0,
  src = DRAGON_DOTLOTTIE_SRC,
  renderMode = "full",
  interactive = false,
  locked = false,
  fallbackPosterSrc,
  className,
  onTap,
}) => {
  const reducedMotion = Boolean(useReducedMotion());
  const canonicalMood = normalizeMoodToDotLottie(mood);
  const resolvedPoster = fallbackPosterSrc || getStagePosterSrc(stage);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dotLottie, setDotLottie] = useState<DotLottie | null>(null);
  const hasStateMachineRef = useRef(false);
  const loadedClipRef = useRef<string | null>(null);

  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const bounceControls = useAnimationControls();

  // Reset propre si l'URL source change
  useEffect(() => {
    setLoadFailed(false);
    hasStateMachineRef.current = false;
    loadedClipRef.current = null;
  }, [src]);

  // 1. Pause automatique hors viewport & onglet masqué (0 CPU gaspillé)
  useEffect(() => {
    if (
      renderMode === "micro" ||
      typeof IntersectionObserver === "undefined" ||
      !containerRef.current
    ) {
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { rootMargin: "64px" }
    );
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, [renderMode]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setTabVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // 2. Synchronisation vers l'instance dotLottie (State Machine prioritaire, sinon switch de clip)
  const syncInstanceState = useCallback(
    (instance: DotLottie) => {
      if (reducedMotion) {
        try {
          if (hasStateMachineRef.current) instance.stateMachineStop();
          instance.pause();
          instance.setFrame(0);
        } catch {
          // Ignore si non initialisé
        }
        return;
      }

      const themes = instance.manifest?.themes ?? [];
      const targetTheme = STAGE_TO_THEME_ID[stage];
      if (themes.some((t) => t.id === targetTheme)) {
        try {
          instance.setTheme(targetTheme);
        } catch {
          // Optionnel
        }
      }

      if (hasStateMachineRef.current) {
        try {
          instance.stateMachineSetNumericInput(
            "moodIndex",
            MOOD_TO_SM_INDEX[canonicalMood]
          );
          instance.stateMachineSetNumericInput("stage", stage);
          instance.stateMachineSetBooleanInput("isSpeaking", isSpeaking);
          if (inView && tabVisible) {
            instance.unfreeze();
          } else {
            instance.freeze();
          }
        } catch {
          // Ignore si un input n'est pas encore défini
        }
        return;
      }

      const manifestAnims = instance.manifest?.animations ?? [];
      const targetClip = MOOD_TO_CLIP_ID[canonicalMood];
      const availableId = manifestAnims.some((a) => a.id === targetClip)
        ? targetClip
        : manifestAnims[0]?.id;

      if (availableId && loadedClipRef.current !== availableId) {
        loadedClipRef.current = availableId;
        instance.loadAnimation(availableId);
      }

      instance.setLoop(LOOPING_MOODS.has(canonicalMood));
      if (inView && tabVisible) {
        instance.unfreeze();
        instance.play();
      } else {
        instance.freeze();
      }
    },
    [canonicalMood, stage, isSpeaking, reducedMotion, inView, tabVisible]
  );

  const syncRef = useRef(syncInstanceState);
  syncRef.current = syncInstanceState;

  // 3. Abonnement propre aux événements load / loadError avec nettoyage strict & support StrictMode
  useEffect(() => {
    if (!dotLottie) return;

    const handleLoad = () => {
      setLoadFailed(false);
      const sms = dotLottie.manifest?.stateMachines ?? [];
      const hasSM = sms.some((s) => s.id === DRAGON_STATE_MACHINE_ID);
      hasStateMachineRef.current = hasSM;

      if (hasSM && !reducedMotion) {
        try {
          const loaded = dotLottie.stateMachineLoad(DRAGON_STATE_MACHINE_ID);
          if (loaded) {
            dotLottie.stateMachineStart();
          } else {
            hasStateMachineRef.current = false;
          }
        } catch {
          hasStateMachineRef.current = false;
        }
      }
      syncRef.current(dotLottie);
    };

    const handleLoadError = () => {
      setLoadFailed(true);
    };

    dotLottie.addEventListener("load", handleLoad);
    dotLottie.addEventListener("loadError", handleLoadError);

    if (dotLottie.isLoaded) {
      handleLoad();
    }

    return () => {
      dotLottie.removeEventListener("load", handleLoad);
      dotLottie.removeEventListener("loadError", handleLoadError);
    };
  }, [dotLottie, reducedMotion]);

  // 4. Ré-applique les états dès que mood / stage / visibilité changent (via freeze/unfreeze sans geler la SM)
  useEffect(() => {
    if (!dotLottie || !dotLottie.isLoaded) return;
    syncInstanceState(dotLottie);
  }, [dotLottie, syncInstanceState]);

  // 5. Impulsion physique Framer Motion quand burstNonce change (corrige l'ancien bug burstNonce={1})
  const prevBurstRef = useRef<number | null>(null);
  useEffect(() => {
    if (burstNonce <= 0 || reducedMotion) return;
    if (prevBurstRef.current === burstNonce) return;
    prevBurstRef.current = burstNonce;

    void bounceControls.start({
      scale: [1, 0.92, 1.09, 0.98, 1],
      y: [0, 4, -10, 2, 0],
      transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] },
    });

    if (hasStateMachineRef.current && dotLottie) {
      try {
        dotLottie.stateMachineFireEvent("tap");
      } catch {
        // Optionnel
      }
    }
  }, [burstNonce, reducedMotion, bounceControls, dotLottie]);

  const handleInteract = () => {
    if (!interactive) return;
    if (!reducedMotion) {
      void bounceControls.start({
        scale: [1, 0.9, 1.1, 1],
        rotate: [0, -3, 2, 0],
        transition: {
          duration: 0.42,
          times: [0, 0.25, 0.65, 1],
          ease: [0.22, 1, 0.36, 1],
        },
      });
      if (hasStateMachineRef.current && dotLottie) {
        try {
          dotLottie.stateMachineFireEvent("tap");
        } catch {
          // Optionnel
        }
      }
    }
    onTap?.();
  };

  // Mode micro (24-36px) ou fallback propre si le .lottie échoue au chargement
  if (renderMode === "micro" || loadFailed) {
    return (
      <div
        ref={containerRef}
        data-dragon-runtime={
          renderMode === "micro" ? "micro-static" : "fallback-poster"
        }
        className={cn(
          "relative flex h-full w-full items-center justify-center overflow-hidden rounded-full select-none",
          locked && "grayscale opacity-45",
          className
        )}
      >
        <img
          src={resolvedPoster}
          alt={`Dragon DawJang Stade ${stage}`}
          draggable={false}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  const stageAura = STAGE_AURA_STYLE[stage];
  const effectiveAscension = ascension > 0 ? ascension : stage === 5 ? 1 : 0;

  return (
    <motion.div
      ref={containerRef}
      animate={bounceControls}
      whileHover={interactive && !reducedMotion ? { scale: 1.04 } : undefined}
      whileTap={interactive && !reducedMotion ? { scale: 0.94 } : undefined}
      transition={MOTION_SPRINGS.snappy}
      onClick={handleInteract}
      onKeyDown={(e) => {
        if (interactive && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          handleInteract();
        }
      }}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? "Interagir avec le Dragon DawJang" : undefined}
      data-dragon-runtime="dotlottie"
      data-dragon-mood={canonicalMood}
      data-dragon-stage={stage}
      className={cn(
        "relative flex h-full w-full items-center justify-center select-none",
        interactive &&
          "cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        locked && "grayscale opacity-45 contrast-95",
        className
      )}
    >
      {/* Aura subtile évolutive par stade (stades 2..5) */}
      {stage >= 2 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[10%] rounded-full blur-xl"
          style={{
            background: `radial-gradient(circle, ${stageAura.glow} 0%, transparent 72%)`,
          }}
        />
      )}

      <DotLottieReact
        src={src}
        autoplay={!reducedMotion}
        loop={LOOPING_MOODS.has(canonicalMood)}
        dotLottieRefCallback={setDotLottie}
        renderConfig={{
          autoResize: true,
          devicePixelRatio:
            typeof window !== "undefined"
              ? Math.min(window.devicePixelRatio || 1, 2)
              : 1,
        }}
        className="pointer-events-none relative z-10 h-full w-full"
      />

      {/* Orbite d'Ascension pure Framer Motion (stade 5 et Ascensions illimitées) */}
      {effectiveAscension > 0 && !reducedMotion && (
        <motion.div
          aria-hidden="true"
          animate={{ rotate: 360 }}
          transition={{ duration: 18, repeat: Infinity, ease: "linear" }}
          className="pointer-events-none absolute inset-0 z-20"
        >
          {Array.from({ length: Math.min(effectiveAscension, 8) }, (_, i) => {
            const angle = (i / Math.min(effectiveAscension, 8)) * Math.PI * 2;
            const left = 50 + Math.cos(angle) * 46;
            const top = 50 + Math.sin(angle) * 46;
            return (
              <span
                key={i}
                style={{ left: `${left}%`, top: `${top}%` }}
                className="absolute -ml-1.5 -mt-1.5 h-3 w-3 rotate-45 rounded-[2px] border border-emerald-950/60 bg-amber-300 shadow-[0_0_10px_rgba(245,189,65,0.85)]"
              />
            );
          })}
        </motion.div>
      )}
    </motion.div>
  );
};

export default DragonDotLottie;
