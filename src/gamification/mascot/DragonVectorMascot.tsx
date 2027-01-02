// src/gamification/mascot/DragonVectorMascot.tsx
// Mascotte Dragon DawJang 2D Vectorielle — Direction artistique éditoriale adulte (niveau Duolingo) :
// - Zéro esthétique enfantine : proportions élancées et assurées, masque facial géométrique lumineux
//   façon Duo, arcades sourcilières indépendantes, paupières supérieures & inférieures articulées,
//   museau finement facetté, ailes aérodynamiques tendues et plaques ventrales en chevrons ivoire.
// - Micro-interactions Duolingo 60 fps (rAF pur, zéro re-render React) :
//   * Physique de rebond à ressort harmonique (compression tactile à l'appui, élan élastique au clic/validation)
//   * Clignements des yeux vivants (clignement asymétrique avec paupière inférieure + couplage sourcils,
//     clignement d'accueil au survol, clignement de transition émotionnelle, clin d'œil complice au tap)
//   * Lueurs de validation géométriques (onde concentrique émeraude-or, balayage lumineux découpé sur
//     la silhouette crâne/plastron, éclat d'étoile sur la crête frontale et la gemme thoracique).
// - 5 stades d'évolution distincts (Dragonnet -> Wyverne -> Érudit -> Impérial -> Grand Dragon Céleste).

import React, { useEffect, useId, useMemo, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import type { DragonEquipmentSlotId } from "@/gamification/mascot/dragonStageManifest";
import {
  getAuraFinishSpec,
  type DragonAuraFinishId,
} from "@/gamification/mascot/dragonCustomizationStore";
import type { DragonStageNumber } from "@/gamification/tokens";
import type { DragonMood } from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export type DragonVectorDetail = "full" | "badge" | "icon";

export type DragonEmotionalState =
  | "idle"
  | "focus"
  | "success"
  | "failure"
  | "flame"
  | "greeting"
  | "resting";

/** Résout de manière pure l'état émotionnel canonique du dragon 2D depuis n'importe quel DragonMood. */
export function resolveDragonEmotionalState(
  mood: DragonMood = "idle"
): DragonEmotionalState {
  switch (mood) {
    case "focus":
    case "forging":
      return "focus";
    case "celebrate":
    case "trumpetFanfare":
    case "levelUp":
      return "success";
    case "wrongWince":
    case "skeptical":
    case "encourage":
      return "failure";
    case "streak":
    case "streakFire":
      return "flame";
    case "resting":
      return "resting";
    case "greeting":
    case "proudCoach":
      return "greeting";
    default:
      return "idle";
  }
}

export interface DragonVectorMascotProps {
  stage: DragonStageNumber;
  ascension?: number;
  mood?: DragonMood;
  isSpeaking?: boolean;
  equippedSlots?: readonly DragonEquipmentSlotId[];
  highlightSlot?: DragonEquipmentSlotId | null;
  auraFinish?: DragonAuraFinishId;
  /** Direction du regard normalisée [-1..1] */
  lookX?: number;
  lookY?: number;
  /** État de survol pointeur (réveille le regard, redresse les nageoires et déclenche un micro-clignement) */
  hovered?: boolean;
  /** État d'appui actif (compression élastique d'anticipation façon Duolingo avant le rebond) */
  pressed?: boolean;
  /** Impulsion tactile ou événementielle (rebond élastique + clin d'œil) */
  burstNonce?: number;
  /** Impulsion dédiée de lueur de validation (réponse juste, relique équipée, palier validé) */
  validationNonce?: number;
  locked?: boolean;
  detail?: DragonVectorDetail;
  animated?: boolean;
  className?: string;
}

interface StageArtPalette {
  scaleMain: string;
  scaleLight: string;
  scaleShadow: string;
  scaleDeep: string;
  featureInk: string;
  bellyLight: string;
  bellyShade: string;
  bellyLine: string;
  membraneMain: string;
  membraneShade: string;
  hornLight: string;
  hornMain: string;
  hornShade: string;
  irisDeep: string;
  irisGlow: string;
  crestGold: string;
  wingSpanScale: number;
  torsoWidthScale: number;
  hoverOffset: number;
}

const STAGE_PALETTES: Record<DragonStageNumber, StageArtPalette> = {
  1: {
    scaleMain: "#1EB572",
    scaleLight: "#53DF9F",
    scaleShadow: "#128A56",
    scaleDeep: "#0B623D",
    featureInk: "#07261A",
    bellyLight: "#FCF6E6",
    bellyShade: "#EDE0BE",
    bellyLine: "#D4C090",
    membraneMain: "#E8B838",
    membraneShade: "#C58D16",
    hornLight: "#FBE07A",
    hornMain: "#E6A825",
    hornShade: "#B3740D",
    irisDeep: "#09261C",
    irisGlow: "#26B57D",
    crestGold: "#F7D35C",
    wingSpanScale: 0.84,
    torsoWidthScale: 0.96,
    hoverOffset: 2,
  },
  2: {
    scaleMain: "#18A267",
    scaleLight: "#49D095",
    scaleShadow: "#0E774B",
    scaleDeep: "#085234",
    featureInk: "#062117",
    bellyLight: "#FAF3E0",
    bellyShade: "#E6D2A8",
    bellyLine: "#C8AE78",
    membraneMain: "#DC633B",
    membraneShade: "#AD3F1D",
    hornLight: "#FAD66B",
    hornMain: "#DE921E",
    hornShade: "#A65E0B",
    irisDeep: "#08221A",
    irisGlow: "#2BB885",
    crestGold: "#F5C445",
    wingSpanScale: 0.98,
    torsoWidthScale: 1.0,
    hoverOffset: 0,
  },
  3: {
    scaleMain: "#128F77",
    scaleLight: "#43C3AA",
    scaleShadow: "#0A6655",
    scaleDeep: "#06473C",
    featureInk: "#051F1B",
    bellyLight: "#F8F2E2",
    bellyShade: "#E2D0A8",
    bellyLine: "#BFA979",
    membraneMain: "#DDA538",
    membraneShade: "#AD7614",
    hornLight: "#F6D574",
    hornMain: "#D49622",
    hornShade: "#98620E",
    irisDeep: "#071E1B",
    irisGlow: "#30C2A5",
    crestGold: "#F5CE5C",
    wingSpanScale: 1.04,
    torsoWidthScale: 1.01,
    hoverOffset: -2,
  },
  4: {
    scaleMain: "#11825C",
    scaleLight: "#3FBC8F",
    scaleShadow: "#095B40",
    scaleDeep: "#053F2B",
    featureInk: "#051C14",
    bellyLight: "#FAF3E0",
    bellyShade: "#E2CB9A",
    bellyLine: "#BD9F62",
    membraneMain: "#C93D33",
    membraneShade: "#8F1E18",
    hornLight: "#FCE07E",
    hornMain: "#E3A120",
    hornShade: "#A3660B",
    irisDeep: "#071E17",
    irisGlow: "#34C48F",
    crestGold: "#FAD564",
    wingSpanScale: 1.11,
    torsoWidthScale: 1.04,
    hoverOffset: -4,
  },
  5: {
    scaleMain: "#159D72",
    scaleLight: "#5DE2B0",
    scaleShadow: "#0B6E4E",
    scaleDeep: "#064B35",
    featureInk: "#051D16",
    bellyLight: "#FFFBF0",
    bellyShade: "#EFE0B4",
    bellyLine: "#D0B471",
    membraneMain: "#EEB93A",
    membraneShade: "#C18012",
    hornLight: "#FFF1A8",
    hornMain: "#F0B932",
    hornShade: "#B4750E",
    irisDeep: "#071E18",
    irisGlow: "#46DDA6",
    crestGold: "#FFF09E",
    wingSpanScale: 1.16,
    torsoWidthScale: 1.05,
    hoverOffset: -7,
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export const DragonVectorMascot: React.FC<DragonVectorMascotProps> = ({
  stage,
  ascension = 0,
  mood = "idle",
  isSpeaking = false,
  equippedSlots = [],
  highlightSlot = null,
  auraFinish = "emerald",
  lookX = 0,
  lookY = 0,
  hovered = false,
  pressed = false,
  burstNonce = 0,
  validationNonce = 0,
  locked = false,
  detail = "full",
  animated = true,
  className,
}) => {
  const uid = useId().replace(/:/g, "");
  const reduced = Boolean(useReducedMotion());
  const palette = STAGE_PALETTES[stage] ?? STAGE_PALETTES[1];
  const auraSpec = getAuraFinishSpec(auraFinish);
  const emotion = resolveDragonEmotionalState(mood);

  const shouldAnimate = animated && !reduced && detail === "full";
  const showGem =
    equippedSlots.includes("gem") || (detail !== "full" && stage >= 2);
  const showScarf =
    equippedSlots.includes("scarf") || (detail !== "full" && stage >= 3);
  const showCrown =
    equippedSlots.includes("crown") || (detail !== "full" && stage >= 4);
  const showHalo = stage === 5 || equippedSlots.includes("halo");
  const showGlasses = stage === 3;
  const showRoyalMantle = stage >= 4;
  const showRoyalCape = stage === 5;
  const gemAccent =
    auraFinish === "emerald" ? palette.scaleLight : auraSpec.gemHex;
  const haloAccent =
    auraFinish === "emerald" ? "#F0B932" : auraSpec.rimHex;

  // Refs squelettiques (animés directement à 60 fps sans re-render React)
  const shadowRef = useRef<SVGEllipseElement | null>(null);
  const rigRootRef = useRef<SVGGElement | null>(null);
  const torsoBreathRef = useRef<SVGGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const leftWingRef = useRef<SVGGElement | null>(null);
  const rightWingRef = useRef<SVGGElement | null>(null);
  const tailRef = useRef<SVGGElement | null>(null);
  const tailTipRef = useRef<SVGGElement | null>(null);
  const leftFinRef = useRef<SVGGElement | null>(null);
  const rightFinRef = useRef<SVGGElement | null>(null);
  const leftArmRef = useRef<SVGGElement | null>(null);
  const rightArmRef = useRef<SVGGElement | null>(null);
  const leftFootRef = useRef<SVGGElement | null>(null);
  const rightFootRef = useRef<SVGGElement | null>(null);
  const leftPupilRef = useRef<SVGGElement | null>(null);
  const rightPupilRef = useRef<SVGGElement | null>(null);
  const leftCatchlightRef = useRef<SVGCircleElement | null>(null);
  const rightCatchlightRef = useRef<SVGCircleElement | null>(null);
  const leftLidRef = useRef<SVGRectElement | null>(null);
  const rightLidRef = useRef<SVGRectElement | null>(null);
  const leftLidCreaseRef = useRef<SVGPathElement | null>(null);
  const rightLidCreaseRef = useRef<SVGPathElement | null>(null);
  const leftLowerLidRef = useRef<SVGRectElement | null>(null);
  const rightLowerLidRef = useRef<SVGRectElement | null>(null);
  const leftBrowRef = useRef<SVGGElement | null>(null);
  const rightBrowRef = useRef<SVGGElement | null>(null);
  const happyEyesRef = useRef<SVGGElement | null>(null);
  const crestSheenRef = useRef<SVGGElement | null>(null);
  const crestFlareRef = useRef<SVGGElement | null>(null);
  const gemFlareRef = useRef<SVGGElement | null>(null);
  const glassesSheenRef = useRef<SVGGElement | null>(null);
  const bodyValidationSheenRef = useRef<SVGGElement | null>(null);
  const headValidationSheenRef = useRef<SVGGElement | null>(null);
  const validationRingRef = useRef<SVGGElement | null>(null);
  const validationOuterRingRef = useRef<SVGCircleElement | null>(null);
  const failureRingRef = useRef<SVGCircleElement | null>(null);
  const scarfTailsRef = useRef<SVGGElement | null>(null);
  const astrolabeRef = useRef<SVGGElement | null>(null);
  const ascensionRingRef = useRef<SVGGElement | null>(null);
  const capeRef = useRef<SVGGElement | null>(null);
  const speakMouthRef = useRef<SVGGElement | null>(null);
  const winceMouthRef = useRef<SVGGElement | null>(null);
  const flameRef = useRef<SVGGElement | null>(null);
  const sparkClusterRef = useRef<SVGGElement | null>(null);
  const successRaysRef = useRef<SVGGElement | null>(null);
  const focusReticleRef = useRef<SVGGElement | null>(null);
  const failureAccentRef = useRef<SVGGElement | null>(null);
  const sleepZRef = useRef<SVGGElement | null>(null);

  const liveRef = useRef({
    mood,
    emotion,
    stage,
    isSpeaking,
    lookX,
    lookY,
    hovered,
    pressed,
    hoverBase: palette.hoverOffset,
  });
  liveRef.current = {
    mood,
    emotion,
    stage,
    isSpeaking,
    lookX,
    lookY,
    hovered,
    pressed,
    hoverBase: palette.hoverOffset,
  };

  // Clocks & impulsions micro-interactives (rebond ressort, clignement réactif, lueur de validation)
  const burstClockRef = useRef<number>(0);
  const enterClockRef = useRef<number>(0);
  const validationGlowClockRef = useRef<number>(0);
  const failureGlowClockRef = useRef<number>(0);
  const requestedBlinkModeRef = useRef<"none" | "single" | "wink" | "double">("none");
  const springKickRef = useRef<number>(0);

  const lastTrackedEmotionRef = useRef<DragonEmotionalState>(emotion);
  const prevBurstRef = useRef<number>(burstNonce);
  const prevValidationRef = useRef<number>(validationNonce);
  const prevHoveredRef = useRef<boolean>(hovered);
  const prevPressedRef = useRef<boolean>(pressed);

  useEffect(() => {
    if (burstNonce > 0 && burstNonce !== prevBurstRef.current) {
      burstClockRef.current = 1;
      enterClockRef.current = 0;
      springKickRef.current = emotion === "failure" ? -95 : 195;
      requestedBlinkModeRef.current =
        emotion === "failure" ? "single" : "wink";
      if (emotion === "failure") {
        failureGlowClockRef.current = 1;
      } else if (emotion !== "focus") {
        validationGlowClockRef.current = 1;
      }
    }
    prevBurstRef.current = burstNonce;
  }, [burstNonce, emotion]);

  useEffect(() => {
    if (validationNonce > 0 && validationNonce !== prevValidationRef.current) {
      validationGlowClockRef.current = 1;
      springKickRef.current = Math.max(springKickRef.current, 210);
      burstClockRef.current = Math.max(burstClockRef.current, 0.92);
      requestedBlinkModeRef.current = "double";
    }
    prevValidationRef.current = validationNonce;
  }, [validationNonce]);

  useEffect(() => {
    if (emotion !== lastTrackedEmotionRef.current) {
      lastTrackedEmotionRef.current = emotion;
      enterClockRef.current = 0;
      requestedBlinkModeRef.current = "single";
      if (emotion === "success") {
        burstClockRef.current = 1;
        validationGlowClockRef.current = 1;
        springKickRef.current = 215;
      } else if (emotion === "flame") {
        validationGlowClockRef.current = 0.85;
        springKickRef.current = 150;
      } else if (emotion === "failure") {
        failureGlowClockRef.current = 1;
        springKickRef.current = -85;
      } else if (emotion === "focus") {
        springKickRef.current = -48;
      }
    }
  }, [emotion]);

  useEffect(() => {
    if (hovered && !prevHoveredRef.current) {
      requestedBlinkModeRef.current = "single";
      springKickRef.current = Math.max(springKickRef.current, 72);
    }
    prevHoveredRef.current = hovered;
  }, [hovered]);

  useEffect(() => {
    // Relâchement d'appui : détente élastique immédiate façon Duolingo
    if (!pressed && prevPressedRef.current) {
      springKickRef.current = Math.max(springKickRef.current, 165);
    }
    prevPressedRef.current = pressed;
  }, [pressed]);

  // Moteur d'animation 60 fps : ressort harmonique, clignements réalistes et lueurs de validation
  useEffect(() => {
    if (!shouldAnimate) return;

    let rafId = 0;
    let lastTs = performance.now();
    let t = 0;

    // Solveur de ressort harmonique sous-amorti pour le rebond Duolingo (pos = déplacement vertical positif vers le haut)
    let springPos = 0;
    let springVel = 0;
    let pressAmount = 0;
    let hoverAmount = 0;

    // État continu amorti
    let curGazeX = 0;
    let curGazeY = 0;
    let curPupilScale = 1;
    let curBodyY = liveRef.current.hoverBase;
    let curBodyRot = 0;
    let curHeadX = 0;
    let curHeadY = 0;
    let curHeadTilt = 0;
    let curLeftWing = -2;
    let curRightWing = 2;
    let curLeftArm = 0;
    let curRightArm = 0;
    let curTailDeg = 0;
    let curTailTipDeg = 0;
    let curFinBase = 1;
    let curLeftLid = 3.2;
    let curRightLid = 3.2;
    let curLeftLowerLid = 0;
    let curRightLowerLid = 0;
    let curLeftBrowY = 0;
    let curRightBrowY = 0;
    let curLeftBrowRot = 0;
    let curRightBrowRot = 0;

    // Clignement expressif (simple, double, clin d'œil asymétrique au tap)
    let blinkTimer = 2.0 + Math.random() * 2.2;
    let blinkPhase = 0;
    let activeBlinkKind: "single" | "double" | "wink" = "single";
    let pendingSecondBlink = false;

    let saccadeTimer = 2.1 + Math.random() * 2.2;
    let saccadeTargetX = 0;
    let saccadeTargetY = 0;

    let focusScanPhase = 0;
    let wingSnapTimer = 5.0 + Math.random() * 4.0;
    let wingSnapEnergy = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        lastTs = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      t += dt;
      enterClockRef.current = Math.min(4, enterClockRef.current + dt);
      const enterT = enterClockRef.current;

      const {
        emotion: em,
        stage: st,
        isSpeaking: speaking,
        lookX: lx,
        lookY: ly,
        hovered: isHovered,
        pressed: isPressed,
        hoverBase,
      } = liveRef.current;

      const isSuccess = em === "success";
      const isFailure = em === "failure";
      const isFocus = em === "focus";
      const isFlame = em === "flame";
      const isSleep = em === "resting";
      const isGreet = em === "greeting";
      const isIdle = em === "idle";

      // 0. Physique tactile : ressort harmonique + compression d'appui + éveil au survol
      if (springKickRef.current !== 0) {
        springVel += springKickRef.current;
        springKickRef.current = 0;
      }
      const stiffness = 235;
      const dampingCoeff = 15.5;
      const springAccel = -stiffness * springPos - dampingCoeff * springVel;
      springVel += springAccel * dt;
      springPos += springVel * dt;
      springPos = clamp(springPos, -18, 22);

      pressAmount = damp(pressAmount, isPressed ? 1 : 0, 28, dt);
      hoverAmount = damp(hoverAmount, isHovered ? 1 : 0, 14, dt);

      // Déformation élastique squash-and-stretch pilotée par la vélocité du ressort & l'appui
      const springStretch = clamp(springVel * 0.00052, -0.075, 0.085);
      const pressSquashX = pressAmount * 0.075;
      const pressSquashY = -pressAmount * 0.085;
      const pressDropY = pressAmount * 5.6;

      // 1. Impulsion contrôlée (anticipation + bond + déploiement d'ailes)
      let burstY = 0;
      let burstSX = 1;
      let burstSY = 1;
      let burstWing = 0;
      let burstSparkProgress = 0;

      if (burstClockRef.current > 0) {
        burstClockRef.current = Math.max(0, burstClockRef.current - dt * 1.85);
        const p = 1 - burstClockRef.current;
        burstSparkProgress = p;
        if (isFailure) {
          const recoil = Math.sin(Math.min(1, p * 2.4) * Math.PI);
          burstY = recoil * 3.8;
          burstSX = 1 + recoil * 0.035;
          burstSY = 1 - recoil * 0.035;
          burstWing = -recoil * 9;
        } else if (isFocus) {
          const lock = Math.sin(Math.min(1, p * 2.8) * Math.PI);
          burstY = lock * 2.6;
          burstSX = 1 + lock * 0.025;
          burstSY = 1 - lock * 0.025;
          burstWing = -lock * 6;
        } else if (p < 0.14) {
          const a = p / 0.14;
          burstY = Math.sin(a * Math.PI) * 4.2;
          burstSX = 1 + a * 0.06;
          burstSY = 1 - a * 0.055;
          burstWing = -7 * a;
        } else {
          const k = (p - 0.14) / 0.86;
          const arc = Math.sin(k * Math.PI);
          const settle = Math.sin(k * Math.PI * 2.4) * Math.exp(-k * 3.5);
          burstY = -arc * 12.5;
          burstSX = 1 - settle * 0.055;
          burstSY = 1 + settle * 0.065;
          burstWing = arc * 32;
        }
      }

      // Avancement des lueurs de validation / correction
      if (validationGlowClockRef.current > 0) {
        validationGlowClockRef.current = Math.max(
          0,
          validationGlowClockRef.current - dt * 1.35
        );
      }
      if (failureGlowClockRef.current > 0) {
        failureGlowClockRef.current = Math.max(
          0,
          failureGlowClockRef.current - dt * 1.55
        );
      }

      // 2. Micro-vie contextuelle (saccades, lecture analytique, battement d'ailes)
      if (isFocus) {
        focusScanPhase = (focusScanPhase + dt * 0.62) % 1;
      } else {
        saccadeTimer -= dt;
        if (saccadeTimer <= 0) {
          if (Math.abs(saccadeTargetX) > 0.15) {
            saccadeTargetX = 0;
            saccadeTargetY = 0;
            saccadeTimer = 2.4 + Math.random() * 2.6;
          } else {
            saccadeTargetX = (Math.random() - 0.5) * 1.1;
            saccadeTargetY = (Math.random() - 0.5) * 0.38;
            saccadeTimer = 1.2 + Math.random() * 1.4;
          }
        }
      }

      if (isIdle) {
        wingSnapTimer -= dt;
        if (wingSnapTimer <= 0) {
          wingSnapEnergy = 1;
          wingSnapTimer = 5.4 + Math.random() * 4.5;
        }
      }
      if (wingSnapEnergy > 0) {
        wingSnapEnergy = Math.max(0, wingSnapEnergy - dt * 1.9);
      }

      // 3. Chorégraphies d'entrée dédiées par état émotionnel
      const focusLockPulse =
        isFocus && enterT < 0.6 ? Math.sin((enterT / 0.6) * Math.PI) : 0;

      const failureShakeEnv =
        isFailure && enterT < 0.85 ? Math.exp(-enterT * 4.2) : 0;
      const failureHeadShakeDeg = isFailure
        ? Math.sin(enterT * Math.PI * 6.2) * failureShakeEnv * 10.5
        : 0;
      const failureHeadShakeX = isFailure
        ? Math.sin(enterT * Math.PI * 6.2) * failureShakeEnv * 4.8
        : 0;
      const failureRecoilDip =
        isFailure && enterT < 0.45
          ? Math.sin((enterT / 0.45) * Math.PI) * 3.8
          : 0;

      const successBeat = isSuccess ? Math.sin(t * 5.8) : 0;
      const successEntryLift =
        isSuccess && enterT < 0.75
          ? Math.sin((enterT / 0.75) * Math.PI) * 5.5
          : 0;

      // 4. Cadences respiratoires & ondes secondaires
      const breathFreq = isSuccess
        ? 5.8
        : isFlame
        ? 6.4
        : isSleep
        ? 1.35
        : isFocus
        ? 1.95
        : isFailure
        ? 2.05
        : 2.65;
      const breathSin = Math.sin(t * breathFreq);
      const wingFreq = isSuccess
        ? 10.8
        : isFlame
        ? 12.2
        : isSleep
        ? 1.25
        : isFocus
        ? 2.0
        : isFailure
        ? 2.4
        : isGreet
        ? 6.8
        : wingSnapEnergy > 0
        ? 13.8
        : isHovered
        ? 5.4
        : 3.5;
      const wingWave = Math.sin(t * wingFreq) + 0.25 * Math.sin(t * wingFreq * 2);
      const tailFreq = isSuccess
        ? 8.8
        : isFlame
        ? 8.0
        : isSleep
        ? 1.15
        : isFocus
        ? 1.8
        : isFailure
        ? 2.6
        : isGreet
        ? 5.6
        : isHovered
        ? 4.6
        : 3.0;
      const tailBaseSin = Math.sin(t * tailFreq - 0.5);
      const tailTipSin = Math.sin(t * tailFreq - 1.35);

      // 5. Corps principal (ressort + rebond + squash-and-stretch Duolingo)
      const liftAmp = isSuccess
        ? 7.2
        : isFlame
        ? 4.4
        : isSleep
        ? 1.8
        : isFocus
        ? 1.4
        : isFailure
        ? 1.6
        : st >= 4
        ? 4.6
        : 2.7;

      const targetBodyY =
        hoverBase -
        hoverAmount * 2.4 +
        pressDropY -
        springPos * 0.72 +
        (isSleep ? 5.5 : isFocus ? 2.6 : isFailure ? 3.2 : 0) +
        (isSuccess
          ? -Math.abs(breathSin) * liftAmp - successEntryLift
          : breathSin * liftAmp) +
        (wingSnapEnergy > 0 ? -Math.sin(wingSnapEnergy * Math.PI) * 4.2 : 0) +
        focusLockPulse * 2.2 +
        failureRecoilDip +
        burstY;

      const targetBodyRot = isFailure
        ? -2.2 + Math.sin(t * 2.05) * 0.7 + failureHeadShakeDeg * 0.22
        : isSuccess
        ? Math.sin(t * 4.4) * 3.1
        : isFocus
        ? 1.2 + Math.sin(t * 1.4) * 0.35
        : isFlame
        ? Math.sin(t * 8.2) * 1.6
        : Math.sin(t * 1.4) * 1.0 + curGazeX * hoverAmount * 1.6;

      curBodyY = damp(curBodyY, targetBodyY, 18, dt);
      curBodyRot = damp(curBodyRot, targetBodyRot, 14, dt);

      const breathSquash =
        breathSin *
        (isSleep
          ? 0.018
          : isSuccess
          ? 0.025
          : isFocus
          ? 0.009
          : isFailure
          ? 0.014
          : 0.013);
      const focusCompress = focusLockPulse * 0.018;
      const rootSX =
        (1 + breathSquash + focusCompress - springStretch + pressSquashX) *
        burstSX;
      const rootSY =
        (1 - breathSquash - focusCompress + springStretch + pressSquashY) *
        burstSY;

      rigRootRef.current?.setAttribute(
        "transform",
        `translate(130 ${(180 + curBodyY).toFixed(2)}) rotate(${curBodyRot.toFixed(2)}) scale(${rootSX.toFixed(4)} ${rootSY.toFixed(4)}) translate(-130 -180)`
      );

      const chestScale =
        1 +
        Math.sin(t * breathFreq - 0.35) * (isFocus ? 0.01 : 0.018) +
        (isSuccess ? 0.022 : 0) +
        hoverAmount * 0.012;
      torsoBreathRef.current?.setAttribute(
        "transform",
        `translate(130 166) scale(${chestScale.toFixed(4)} ${(2 - chestScale).toFixed(4)}) translate(-130 -166)`
      );

      if (shadowRef.current) {
        const lift = clamp(1 + (curBodyY - hoverBase) / 34, 0.64, 1.18);
        shadowRef.current.setAttribute("rx", (48 * lift).toFixed(2));
        shadowRef.current.setAttribute("opacity", (0.24 * lift).toFixed(2));
      }

      // 6. Regard intelligent & expressif
      const hasUserLook = Math.abs(lx) > 0.03 || Math.abs(ly) > 0.03;
      let targetGX = 0;
      let targetGY = 0;
      if (hasUserLook) {
        targetGX = clamp(lx, -1, 1);
        targetGY = clamp(ly, -1, 1);
      } else if (isFocus) {
        if (focusScanPhase < 0.28) {
          targetGX = -0.45 + (focusScanPhase / 0.28) * 0.9;
          targetGY = 0.14;
        } else if (focusScanPhase < 0.45) {
          targetGX = 0.45;
          targetGY = 0.14;
        } else if (focusScanPhase < 0.62) {
          targetGX = -0.35;
          targetGY = 0.24;
        } else if (focusScanPhase < 0.84) {
          targetGX = -0.35 + ((focusScanPhase - 0.62) / 0.22) * 0.7;
          targetGY = 0.24;
        } else {
          targetGX = 0;
          targetGY = 0.08;
        }
      } else if (isFailure) {
        targetGX = enterT < 1.15 ? 0.78 : enterT < 2.2 ? 0.35 : 0.52;
        targetGY = enterT < 1.15 ? -0.18 : -0.08;
      } else if (isSleep) {
        targetGX = 0;
        targetGY = 0.42;
      } else {
        targetGX = saccadeTargetX;
        targetGY = saccadeTargetY;
      }

      curGazeX = damp(curGazeX, targetGX, isFocus ? 14 : 12, dt);
      curGazeY = damp(curGazeY, targetGY, isFocus ? 14 : 12, dt);

      const targetPupilScale = isFocus
        ? 0.9
        : isFailure
        ? 0.94
        : isGreet || isHovered
        ? 1.07
        : 1.0;
      curPupilScale = damp(curPupilScale, targetPupilScale, 11, dt);

      // 7. Tête articulée (suivi secondaire du ressort + port attentif)
      const headLagSin = Math.sin(t * breathFreq - 0.45);
      const springHeadFollow = -springVel * 0.012;
      const targetHeadTilt =
        curGazeX * (isFocus ? 3.2 : 5.4) +
        (isGreet ? Math.sin(t * 3.8) * 3.8 : 0) +
        (isSuccess ? Math.sin(t * 5.8 - 0.4) * 4.2 : 0) +
        (isFlame ? -3.4 + Math.sin(t * 9) * 1.4 : 0) +
        (isFocus ? 3.2 + Math.sin(t * 1.2) * 0.6 : 0) +
        (isFailure ? -6.4 + failureHeadShakeDeg : 0) +
        (isSleep
          ? 7.5 + headLagSin * 1.6
          : isIdle
          ? Math.sin(t * 1.6 + 0.4) * 1.5
          : 0);

      const targetHeadY =
        springHeadFollow +
        pressAmount * 1.6 -
        hoverAmount * 1.2 +
        (isFocus
          ? 3.8 + focusLockPulse * 1.4
          : isFailure
          ? 2.2 + failureRecoilDip * 0.45
          : isSuccess
          ? -2.4 - Math.abs(successBeat) * 1.8
          : isSleep
          ? 4.0
          : isFlame
          ? -1.8
          : headLagSin * 1.8) +
        (speaking ? -Math.abs(Math.sin(t * 14)) * 1.6 : 0);

      const targetHeadX = isFailure ? failureHeadShakeX : 0;

      curHeadTilt = damp(curHeadTilt, targetHeadTilt, isFailure ? 22 : 14, dt);
      curHeadY = damp(curHeadY, targetHeadY, 15, dt);
      curHeadX = damp(curHeadX, targetHeadX, 24, dt);

      headRef.current?.setAttribute(
        "transform",
        `translate(${(130 + curHeadX).toFixed(2)} ${(126 + curHeadY).toFixed(2)}) rotate(${curHeadTilt.toFixed(2)}) translate(-130 -126)`
      );

      // 8. Ailes aérodynamiques articulées (suivi de rebond élastique)
      const springWingFlare = clamp(springPos * 1.35, -10, 20);
      const baseLeftWing =
        (isSleep
          ? 26
          : isFocus
          ? 19
          : isFailure
          ? 17
          : isFlame
          ? -16
          : isSuccess
          ? -18
          : -2) -
        hoverAmount * 5 +
        pressAmount * 9;
      const baseRightWing = isFailure ? 11 + pressAmount * 6 : baseLeftWing;
      const wingAmp = isSuccess
        ? 26
        : isFlame
        ? 22
        : isSleep
        ? 2.4
        : isFocus
        ? 1.8
        : isFailure
        ? 3.6
        : isGreet
        ? 14
        : wingSnapEnergy > 0
        ? 22 * wingSnapEnergy + 7
        : isHovered
        ? 12.5
        : 9.5;

      const targetLeftWing =
        baseLeftWing - wingWave * wingAmp - burstWing - springWingFlare;
      const targetRightWing = -(
        baseRightWing -
        wingWave * wingAmp -
        burstWing -
        springWingFlare
      );

      curLeftWing = damp(curLeftWing, targetLeftWing, 15, dt);
      curRightWing = damp(curRightWing, targetRightWing, 15, dt);

      leftWingRef.current?.setAttribute(
        "transform",
        `translate(99 144) rotate(${curLeftWing.toFixed(2)}) translate(-99 -144)`
      );
      rightWingRef.current?.setAttribute(
        "transform",
        `translate(161 144) rotate(${curRightWing.toFixed(2)}) translate(-161 -144)`
      );

      // 9. Queue expressive avec suivi secondaire du rebond
      const tailAmp = isSuccess
        ? 18
        : isFlame
        ? 14
        : isSleep
        ? 2.2
        : isFocus
        ? 2.6
        : isFailure
        ? 4.2
        : isGreet
        ? 12
        : isHovered
        ? 11
        : 8.2;
      const targetTailDeg =
        tailBaseSin * tailAmp -
        springPos * 0.55 +
        (isSuccess ? -7 : isFailure ? 11 : isFocus ? 4 : 0);
      const failureTipFlick =
        isFailure && Math.sin(t * 2.1) > 0.82 ? Math.sin(t * 24) * 9 : 0;
      const targetTailTipDeg =
        tailTipSin * tailAmp * 0.62 - springVel * 0.04 + failureTipFlick;

      curTailDeg = damp(curTailDeg, targetTailDeg, 13, dt);
      curTailTipDeg = damp(curTailTipDeg, targetTailTipDeg, 16, dt);

      tailRef.current?.setAttribute(
        "transform",
        `translate(158 188) rotate(${curTailDeg.toFixed(2)}) translate(-158 -188)`
      );
      tailTipRef.current?.setAttribute(
        "transform",
        `translate(206 164) rotate(${curTailTipDeg.toFixed(2)}) translate(-206 -164)`
      );

      // 10. Nageoires temporales (s'éveillent au survol, s'aplatissent à l'appui/échec)
      const targetFinBase =
        (isFailure
          ? -13 - failureShakeEnv * 6
          : isSleep
          ? -12
          : isSuccess
          ? 10
          : isFocus
          ? 5
          : isFlame
          ? -6
          : 1) +
        hoverAmount * 4.5 -
        pressAmount * 6.5;
      curFinBase = damp(curFinBase, targetFinBase, 15, dt);
      const finWave =
        Math.sin(t * 4.2 - 0.6) * (isSuccess ? 4.8 : isFocus ? 0.9 : 2.0);
      leftFinRef.current?.setAttribute(
        "transform",
        `translate(86 88) rotate(${(-curFinBase - finWave).toFixed(2)}) translate(-86 -88)`
      );
      rightFinRef.current?.setAttribute(
        "transform",
        `translate(174 88) rotate(${(curFinBase + finWave).toFixed(2)}) translate(-174 -88)`
      );

      // 11. Avant-bras expressifs
      const targetLeftArm =
        (isSuccess
          ? -40 + Math.sin(t * 11.4) * 11
          : isGreet
          ? -38 + Math.sin(t * 9) * 12
          : isFlame
          ? -18 + Math.sin(t * 13) * 5
          : isFocus
          ? 16
          : isFailure
          ? -24 + Math.sin(t * 3.4) * 3.5
          : breathSin * 3.2) -
        springPos * 0.85;

      const targetRightArm =
        (isSuccess
          ? 40 - Math.sin(t * 11.4 + 0.4) * 11
          : isGreet
          ? 8 - breathSin * 3
          : isFlame
          ? 18 - Math.sin(t * 13) * 5
          : isFocus
          ? -16
          : isFailure
          ? -8 - breathSin * 2
          : -breathSin * 3.2) +
        springPos * 0.85;

      curLeftArm = damp(curLeftArm, targetLeftArm, 14, dt);
      curRightArm = damp(curRightArm, targetRightArm, 14, dt);

      leftArmRef.current?.setAttribute(
        "transform",
        `translate(102 154) rotate(${curLeftArm.toFixed(2)}) translate(-102 -154)`
      );
      rightArmRef.current?.setAttribute(
        "transform",
        `translate(158 154) rotate(${curRightArm.toFixed(2)}) translate(-158 -154)`
      );

      // 12. Pieds équilibrés (suivi de saut)
      const footKick = isSuccess
        ? Math.sin(t * 11.4) * 8.5
        : st === 5
        ? Math.sin(t * 2.7 - 0.5) * 4.5
        : burstY < -4 || springPos > 4
        ? clamp(springPos * 0.75 + 4, 0, 12)
        : 0;
      leftFootRef.current?.setAttribute(
        "transform",
        `translate(107 210) rotate(${footKick.toFixed(2)}) translate(-107 -210)`
      );
      rightFootRef.current?.setAttribute(
        "transform",
        `translate(153 210) rotate(${(-footKick).toFixed(2)}) translate(-153 -210)`
      );

      // 13. Pupilles + micro-scintillement du reflet oculaire
      const px = curGazeX * 3.9;
      const py = curGazeY * 2.9;
      leftPupilRef.current?.setAttribute(
        "transform",
        `translate(${(109 + px).toFixed(2)} ${(91 + py).toFixed(2)}) scale(${curPupilScale.toFixed(3)}) translate(-109 -91)`
      );
      rightPupilRef.current?.setAttribute(
        "transform",
        `translate(${(151 + px).toFixed(2)} ${(91 + py).toFixed(2)}) scale(${curPupilScale.toFixed(3)}) translate(-151 -91)`
      );
      const catchR =
        3.1 + hoverAmount * 0.35 + validationGlowClockRef.current * 0.45;
      leftCatchlightRef.current?.setAttribute("r", catchR.toFixed(2));
      rightCatchlightRef.current?.setAttribute("r", catchR.toFixed(2));

      // 14. Clignement des yeux vivant & réactif (simple, double, clin d'œil au tap, rencontre paupière basse)
      if (requestedBlinkModeRef.current !== "none") {
        const req = requestedBlinkModeRef.current;
        requestedBlinkModeRef.current = "none";
        if (blinkPhase === 0) {
          activeBlinkKind = req;
          pendingSecondBlink = req === "double";
          blinkPhase = 0.001;
        }
      }

      blinkTimer -= dt;
      if (blinkTimer <= 0 && blinkPhase === 0) {
        blinkPhase = 0.001;
        activeBlinkKind = "single";
        pendingSecondBlink = !isFocus && Math.random() < 0.28;
      }

      const targetLeftLid = isFocus
        ? 9.2
        : isFailure
        ? 10.2
        : isFlame
        ? 6.6
        : 3.2;
      const targetRightLid = isFocus
        ? 9.2
        : isFailure
        ? 3.1
        : isFlame
        ? 6.6
        : 3.2;

      const targetLeftLowerLid = isFocus ? 3.8 : isFailure ? 2.6 : 0;
      const targetRightLowerLid = isFocus ? 3.8 : isFailure ? 1.2 : 0;

      curLeftLid = damp(curLeftLid, targetLeftLid, 15, dt);
      curRightLid = damp(curRightLid, targetRightLid, 15, dt);
      curLeftLowerLid = damp(curLeftLowerLid, targetLeftLowerLid, 14, dt);
      curRightLowerLid = damp(curRightLowerLid, targetRightLowerLid, 14, dt);

      let blinkLeftOverlay = 0;
      let blinkRightOverlay = 0;
      let blinkLowerBoostL = 0;
      let blinkLowerBoostR = 0;
      let blinkBrowDipL = 0;
      let blinkBrowDipR = 0;

      if (blinkPhase > 0) {
        const blinkSpeed = activeBlinkKind === "wink" ? 5.8 : 8.6;
        blinkPhase += dt * blinkSpeed;
        if (blinkPhase >= 1) {
          if (pendingSecondBlink) {
            pendingSecondBlink = false;
            activeBlinkKind = "single";
            blinkPhase = 0.001;
          } else {
            blinkPhase = 0;
            blinkTimer = isFocus
              ? 3.6 + Math.random() * 2.4
              : 2.3 + Math.random() * 2.5;
          }
        } else {
          // Courbe de clignement réaliste : fermeture vive, micro-maintien, réouverture fluide
          const bell = Math.pow(Math.sin(blinkPhase * Math.PI), 0.72);
          if (activeBlinkKind === "wink") {
            // Clin d'œil complice sur l'œil droit, léger plissement sur le gauche
            blinkRightOverlay = bell * 34;
            blinkLowerBoostR = bell * 5.2;
            blinkBrowDipR = bell * 2.2;
            blinkLeftOverlay = bell * 4.5;
          } else {
            blinkLeftOverlay = bell * 34;
            blinkRightOverlay = bell * 34;
            blinkLowerBoostL = bell * 3.4;
            blinkLowerBoostR = bell * 3.4;
            blinkBrowDipL = bell * 1.6;
            blinkBrowDipR = bell * 1.6;
          }
        }
      }

      const finalLeftLid = Math.max(curLeftLid, blinkLeftOverlay);
      const finalRightLid = Math.max(curRightLid, blinkRightOverlay);
      leftLidRef.current?.setAttribute("height", finalLeftLid.toFixed(2));
      rightLidRef.current?.setAttribute("height", finalRightLid.toFixed(2));

      leftLowerLidRef.current?.setAttribute(
        "y",
        (106 - (curLeftLowerLid + blinkLowerBoostL)).toFixed(2)
      );
      rightLowerLidRef.current?.setAttribute(
        "y",
        (106 - (curRightLowerLid + blinkLowerBoostR)).toFixed(2)
      );

      // Pli ciliaire net quand la paupière ferme complètement (rendu vectoriel façon Duolingo)
      const leftCreaseOp = finalLeftLid > 24 ? clamp((finalLeftLid - 24) / 8, 0, 0.9) : 0;
      const rightCreaseOp = finalRightLid > 24 ? clamp((finalRightLid - 24) / 8, 0, 0.9) : 0;
      leftLidCreaseRef.current?.setAttribute("opacity", leftCreaseOp.toFixed(2));
      rightLidCreaseRef.current?.setAttribute("opacity", rightCreaseOp.toFixed(2));

      // 15. Sourcils articulés indépendamment + couplage au clignement et au survol
      const targetLeftBrowY =
        (isFocus
          ? 2.2
          : isFailure
          ? 2.8
          : isSuccess
          ? -3.4
          : isGreet
          ? -1.8
          : breathSin * 0.55) -
        hoverAmount * 1.4 +
        blinkBrowDipL;
      const targetRightBrowY =
        (isFocus
          ? 2.2
          : isFailure
          ? -3.8 - Math.sin(t * 2.4) * 0.7
          : isSuccess
          ? -3.4
          : isGreet
          ? -1.8
          : breathSin * 0.55) -
        hoverAmount * 1.4 +
        blinkBrowDipR;
      const targetLeftBrowRot = isFocus
        ? 9.5
        : isFailure
        ? 6.5
        : isSuccess
        ? -7.0
        : isFlame
        ? 11
        : 0;
      const targetRightBrowRot = isFocus
        ? -9.5
        : isFailure
        ? -11.5
        : isSuccess
        ? 7.0
        : isFlame
        ? -11
        : 0;

      curLeftBrowY = damp(curLeftBrowY, targetLeftBrowY, 16, dt);
      curRightBrowY = damp(curRightBrowY, targetRightBrowY, 16, dt);
      curLeftBrowRot = damp(curLeftBrowRot, targetLeftBrowRot, 15, dt);
      curRightBrowRot = damp(curRightBrowRot, targetRightBrowRot, 15, dt);

      leftBrowRef.current?.setAttribute(
        "transform",
        `translate(107 ${(74 + curLeftBrowY).toFixed(2)}) rotate(${curLeftBrowRot.toFixed(2)}) translate(-107 -74)`
      );
      rightBrowRef.current?.setAttribute(
        "transform",
        `translate(153 ${(74 + curRightBrowY).toFixed(2)}) rotate(${curRightBrowRot.toFixed(2)}) translate(-153 -74)`
      );

      // Flexion dynamique des yeux rieurs en Succès
      if (happyEyesRef.current) {
        const happyBounceY = -Math.abs(successBeat) * 1.4 - springPos * 0.14;
        const happyScaleY = 1 + Math.abs(successBeat) * 0.06;
        happyEyesRef.current.setAttribute(
          "transform",
          `translate(130 ${(89 + happyBounceY).toFixed(2)}) scale(1 ${happyScaleY.toFixed(3)}) translate(-130 -89)`
        );
      }

      // 16. Lueurs de validation géométriques (balayage silhouette, onde concentrique, éclat crête & gemme)
      const valClock = validationGlowClockRef.current;
      const valP = valClock > 0 ? 1 - valClock : 0;

      // Balayage lumineux diagonal découpé sur la tête et le torse (validation / succès)
      const sheenCycle = valClock > 0 ? valP : isSuccess ? (t * 0.55) % 1 : 0;
      const sheenActive = valClock > 0 || (isSuccess && sheenCycle < 0.42);
      const sheenNorm =
        valClock > 0 ? clamp(valP / 0.72, 0, 1) : clamp(sheenCycle / 0.42, 0, 1);
      const sheenOp = sheenActive
        ? Math.sin(sheenNorm * Math.PI) * (valClock > 0 ? 0.52 : 0.28)
        : 0;
      const sheenShiftX = -110 + sheenNorm * 230;
      if (bodyValidationSheenRef.current) {
        bodyValidationSheenRef.current.setAttribute("opacity", sheenOp.toFixed(2));
        bodyValidationSheenRef.current.setAttribute(
          "transform",
          `translate(${sheenShiftX.toFixed(1)} 0)`
        );
      }
      if (headValidationSheenRef.current) {
        headValidationSheenRef.current.setAttribute("opacity", sheenOp.toFixed(2));
        headValidationSheenRef.current.setAttribute(
          "transform",
          `translate(${sheenShiftX.toFixed(1)} 0)`
        );
      }

      // Onde de validation concentrique émeraude-or derrière le dragon
      if (validationRingRef.current) {
        const ringOp = valClock > 0 ? Math.sin(valP * Math.PI) * 0.85 : 0;
        const ringScale = 0.64 + valP * 0.66;
        validationRingRef.current.setAttribute("opacity", ringOp.toFixed(2));
        validationRingRef.current.setAttribute(
          "transform",
          `translate(130 128) scale(${ringScale.toFixed(3)}) translate(-130 -128)`
        );
      }
      if (validationOuterRingRef.current) {
        const outerP = clamp((valP - 0.12) / 0.88, 0, 1);
        const outerOp = valClock > 0 && valP > 0.12 ? Math.sin(outerP * Math.PI) * 0.55 : 0;
        const outerR = 64 + outerP * 44;
        validationOuterRingRef.current.setAttribute("opacity", outerOp.toFixed(2));
        validationOuterRingRef.current.setAttribute("r", outerR.toFixed(1));
      }

      // Onde ambre-corail sobre sur Échec
      if (failureRingRef.current) {
        const fClock = failureGlowClockRef.current;
        const fP = fClock > 0 ? 1 - fClock : 0;
        const fOp = fClock > 0 ? Math.sin(fP * Math.PI) * 0.52 : 0;
        const fR = 54 + fP * 42;
        failureRingRef.current.setAttribute("opacity", fOp.toFixed(2));
        failureRingRef.current.setAttribute("r", fR.toFixed(1));
      }

      // Éclat d'étoile sur la crête frontale et la gemme thoracique lors de la validation
      const flareOp =
        valClock > 0
          ? Math.sin(valP * Math.PI) * 0.95
          : isSuccess
          ? 0.45 + Math.sin(t * 6.5) * 0.35
          : 0;
      const flareScale =
        valClock > 0
          ? 0.45 + Math.sin(valP * Math.PI) * 0.85
          : 0.72 + Math.sin(t * 6.5) * 0.18;
      if (crestFlareRef.current) {
        crestFlareRef.current.setAttribute("opacity", flareOp.toFixed(2));
        crestFlareRef.current.setAttribute(
          "transform",
          `translate(130 56.5) rotate(${(valP * 45).toFixed(1)}) scale(${flareScale.toFixed(3)}) translate(-130 -56.5)`
        );
      }
      if (gemFlareRef.current) {
        gemFlareRef.current.setAttribute("opacity", flareOp.toFixed(2));
        gemFlareRef.current.setAttribute(
          "transform",
          `translate(130 152) rotate(${(-valP * 45).toFixed(1)}) scale(${flareScale.toFixed(3)}) translate(-130 -152)`
        );
      }

      // Reflet glissant sur la crête frontale et les lunettes (Concentration & Succès & Validation)
      const glintCycle =
        valClock > 0
          ? valP * 0.45
          : isFocus
          ? enterT < 0.8
            ? enterT / 0.8
            : (t * 0.42) % 1
          : isSuccess
          ? (t * 0.65) % 1
          : 0;
      const glintActive =
        (valClock > 0 || isFocus || isSuccess) && glintCycle < 0.45;
      const glintProgress = glintActive ? glintCycle / 0.45 : 0;
      const glintOp = glintActive ? Math.sin(glintProgress * Math.PI) * 0.85 : 0;
      if (crestSheenRef.current) {
        crestSheenRef.current.setAttribute("opacity", glintOp.toFixed(2));
        crestSheenRef.current.setAttribute(
          "transform",
          `translate(${(-6 + glintProgress * 12).toFixed(2)} ${(-4 + glintProgress * 8).toFixed(2)})`
        );
      }
      if (glassesSheenRef.current) {
        const gOp = glintActive ? glintOp * 0.9 : 0.55;
        const gShift = glintActive ? -5 + glintProgress * 11 : 0;
        glassesSheenRef.current.setAttribute("opacity", gOp.toFixed(2));
        glassesSheenRef.current.setAttribute(
          "transform",
          `translate(${gShift.toFixed(2)} 0)`
        );
      }

      // 17. Écharpe & cape (suivi secondaire du rebond)
      if (scarfTailsRef.current) {
        const sway =
          Math.sin(t * 3.5 - 0.8) * (isFocus ? 2.0 : 5.2) +
          wingWave * (isFocus ? 0.6 : 2.0) -
          springVel * 0.035;
        scarfTailsRef.current.setAttribute(
          "transform",
          `translate(115 142) rotate(${sway.toFixed(2)}) translate(-115 -142)`
        );
      }
      if (capeRef.current) {
        const capeSway =
          Math.sin(t * 2.6 - 0.6) * (isFocus ? 1.8 : 3.8) - springVel * 0.02;
        capeRef.current.setAttribute(
          "transform",
          `translate(130 138) rotate(${capeSway.toFixed(2)}) translate(-130 -138)`
        );
      }

      // 18. Astrolabe & Ascension
      if (astrolabeRef.current) {
        const astroSpeed = isFocus ? 7 : isSuccess || valClock > 0 ? 28 : 14;
        astrolabeRef.current.setAttribute(
          "transform",
          `rotate(${((t * astroSpeed) % 360).toFixed(2)} 130 92)`
        );
      }
      if (ascensionRingRef.current) {
        ascensionRingRef.current.setAttribute(
          "transform",
          `rotate(${((t * 22) % 360).toFixed(2)} 130 128)`
        );
      }

      // 19. Micro-articulation buccale
      if (speakMouthRef.current) {
        const msy = speaking
          ? 0.78 + Math.abs(Math.sin(t * 14)) * 0.45
          : isSuccess
          ? 0.96 + Math.abs(successBeat) * 0.14
          : 1;
        speakMouthRef.current.setAttribute(
          "transform",
          `translate(130 112) scale(1 ${msy.toFixed(3)}) translate(-130 -112)`
        );
      }
      if (winceMouthRef.current) {
        const winceSkew = failureShakeEnv * Math.sin(enterT * 24) * 2.2;
        winceMouthRef.current.setAttribute(
          "transform",
          `translate(130 113) rotate(${winceSkew.toFixed(2)}) translate(-130 -113)`
        );
      }

      // 20. Flamme géométrique tendue
      if (flameRef.current) {
        const fsx = 0.94 + Math.sin(t * 21) * 0.12;
        const fsy = 0.92 + Math.cos(t * 18) * 0.16;
        const frot = Math.sin(t * 15) * 4.5;
        flameRef.current.setAttribute(
          "transform",
          `translate(130 118) rotate(${frot.toFixed(2)}) scale(${fsx.toFixed(3)} ${fsy.toFixed(3)}) translate(-130 -118)`
        );
      }

      // 21. Signifiants émotionnels graphiques sobres (Succès / Concentration / Échec)
      if (sparkClusterRef.current) {
        const pulse = isSuccess
          ? 0.82 + Math.sin(t * 6.5) * 0.18
          : valClock > 0
          ? Math.sin(valP * Math.PI) * 0.95
          : !isFailure && !isFocus && burstSparkProgress > 0
          ? Math.sin(burstSparkProgress * Math.PI) * 1.05
          : 0;
        sparkClusterRef.current.setAttribute(
          "opacity",
          clamp(pulse, 0, 1).toFixed(2)
        );
        const sScale = isSuccess
          ? 0.95 + Math.sin(t * 6.5) * 0.08
          : valClock > 0
          ? 0.82 + valP * 0.34
          : 0.78 + burstSparkProgress * 0.34;
        const sDriftY = isSuccess
          ? Math.sin(t * 3.8) * -2.5
          : -(valClock > 0 ? valP : burstSparkProgress) * 6;
        sparkClusterRef.current.setAttribute(
          "transform",
          `translate(130 ${(100 + sDriftY).toFixed(2)}) scale(${sScale.toFixed(3)}) translate(-130 -100)`
        );
      }

      if (successRaysRef.current) {
        const rayP = isSuccess ? clamp(enterT / 0.75, 0, 1) : valP;
        const rayOp = isSuccess
          ? rayP < 1
            ? Math.sin(rayP * Math.PI) * 0.85
            : 0.28 + Math.sin(t * 5.2) * 0.14
          : valClock > 0
          ? Math.sin(valP * Math.PI) * 0.72
          : 0;
        const rayScale = 0.84 + rayP * 0.22;
        successRaysRef.current.setAttribute("opacity", rayOp.toFixed(2));
        successRaysRef.current.setAttribute(
          "transform",
          `translate(130 96) scale(${rayScale.toFixed(3)}) translate(-130 -96)`
        );
      }

      if (focusReticleRef.current) {
        const fLock = clamp(enterT / 0.45, 0, 1);
        const fScale = 1.12 - fLock * 0.12 + Math.sin(t * 2.1) * 0.015;
        const fOp = 0.38 + Math.sin(t * 2.1) * 0.18;
        focusReticleRef.current.setAttribute("opacity", fOp.toFixed(2));
        focusReticleRef.current.setAttribute(
          "transform",
          `translate(130 94) scale(${fScale.toFixed(3)}) translate(-130 -94)`
        );
      }

      if (failureAccentRef.current) {
        const aEnv = enterT < 0.7 ? Math.sin((enterT / 0.7) * Math.PI) : 0;
        const aOp = Math.max(0.32 + Math.sin(t * 2.6) * 0.1, aEnv * 0.95);
        const aScale = 0.92 + aEnv * 0.18;
        failureAccentRef.current.setAttribute("opacity", aOp.toFixed(2));
        failureAccentRef.current.setAttribute(
          "transform",
          `translate(194 64) scale(${aScale.toFixed(3)}) translate(-194 -64)`
        );
      }

      // 22. Zzz sobre en Repos
      if (sleepZRef.current) {
        const zCycle = (t * 0.5) % 1;
        const zOp = Math.sin(zCycle * Math.PI) * 0.82;
        sleepZRef.current.setAttribute("opacity", zOp.toFixed(2));
        sleepZRef.current.setAttribute(
          "transform",
          `translate(${(zCycle * 9).toFixed(2)} ${(-zCycle * 15).toFixed(2)})`
        );
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [shouldAnimate]);

  const isHappyEyes = emotion === "success";
  const isSleeping = emotion === "resting";
  const isSkepticalOrWince = emotion === "failure";
  const isFocused = emotion === "focus";
  const isFlameMood = emotion === "flame";
  const isGreeting = emotion === "greeting";

  const crystalCount = detail === "full" ? Math.min(ascension, 8) : 0;

  const wingLeftScale = useMemo(
    () => `translate(99 144) scale(${palette.wingSpanScale}) translate(-99 -144)`,
    [palette.wingSpanScale]
  );
  const wingRightScale = useMemo(
    () => `translate(161 144) scale(${palette.wingSpanScale}) translate(-161 -144)`,
    [palette.wingSpanScale]
  );
  const torsoScale = useMemo(
    () => `translate(130 172) scale(${palette.torsoWidthScale} 1) translate(-130 -172)`,
    [palette.torsoWidthScale]
  );

  const staticLeftLid = isFocused ? 9.2 : isSkepticalOrWince ? 10.2 : isFlameMood ? 6.6 : 3.2;
  const staticRightLid = isFocused ? 9.2 : isSkepticalOrWince ? 3.1 : isFlameMood ? 6.6 : 3.2;
  const staticLeftLowerLidY = isFocused ? 102.2 : isSkepticalOrWince ? 103.4 : 106;
  const staticRightLowerLidY = isFocused ? 102.2 : isSkepticalOrWince ? 104.8 : 106;
  const staticHeadTransform = isFocused
    ? "translate(130 129.5) rotate(3.2) translate(-130 -126)"
    : isSkepticalOrWince
    ? "translate(130 128) rotate(-5.8) translate(-130 -126)"
    : isHappyEyes
    ? "translate(130 123.5) rotate(0) translate(-130 -126)"
    : undefined;
  const staticLeftBrowTransform = isFocused
    ? "translate(107 76.2) rotate(9.5) translate(-107 -74)"
    : isSkepticalOrWince
    ? "translate(107 76.8) rotate(6.5) translate(-107 -74)"
    : isHappyEyes
    ? "translate(107 70.6) rotate(-7) translate(-107 -74)"
    : isFlameMood
    ? "translate(107 75) rotate(11) translate(-107 -74)"
    : undefined;
  const staticRightBrowTransform = isFocused
    ? "translate(153 76.2) rotate(-9.5) translate(-153 -74)"
    : isSkepticalOrWince
    ? "translate(153 70.2) rotate(-11.5) translate(-153 -74)"
    : isHappyEyes
    ? "translate(153 70.6) rotate(7) translate(-153 -74)"
    : isFlameMood
    ? "translate(153 75) rotate(-11) translate(-153 -74)"
    : undefined;

  const renderWing = (side: "left" | "right") => {
    const mirror = side === "right" ? "translate(260 0) scale(-1 1)" : undefined;
    return (
      <g transform={mirror}>
        <path
          d={
            stage === 1
              ? "M 99 144 L 62 110 L 34 122 C 42 138, 42 152, 50 164 C 62 158, 71 164, 79 172 C 87 162, 93 160, 99 159 Z"
              : stage >= 4
              ? "M 99 144 L 54 90 L 12 104 C 24 124, 20 146, 28 168 C 44 158, 56 168, 64 184 C 75 168, 87 167, 99 164 Z"
              : "M 99 144 L 58 98 L 20 112 C 30 130, 28 148, 36 166 C 50 158, 60 167, 68 178 C 78 166, 88 165, 99 162 Z"
          }
          fill={palette.membraneMain}
        />
        <path
          d={
            stage === 1
              ? "M 96 153 C 80 146, 62 148, 50 164 C 62 158, 71 164, 79 172 C 87 162, 93 160, 99 159 Z"
              : stage >= 4
              ? "M 97 154 C 75 144, 46 144, 28 168 C 44 158, 56 168, 64 184 C 75 168, 87 167, 99 164 Z"
              : "M 97 154 C 76 145, 52 145, 36 166 C 50 158, 60 167, 68 178 C 78 166, 88 165, 99 162 Z"
          }
          fill={palette.membraneShade}
          opacity="0.58"
        />
        <path
          d={
            stage === 1
              ? "M 62 114 L 51 161 M 76 126 L 78 168"
              : stage >= 4
              ? "M 54 94 L 30 164 M 72 114 L 63 179"
              : "M 58 102 L 38 162 M 74 120 L 67 174"
          }
          fill="none"
          stroke={palette.scaleShadow}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d={
            stage === 1
              ? "M 101 144 L 61 106 L 31 122 L 40 126 L 62 116 L 98 153 Z"
              : stage >= 4
              ? "M 101 144 L 53 86 L 9 104 L 20 109 L 54 97 L 98 154 Z"
              : "M 101 144 L 57 94 L 17 112 L 27 117 L 58 104 L 98 154 Z"
          }
          fill={palette.scaleShadow}
        />
        <path
          d={
            stage === 1
              ? "M 95 140 L 61 109 L 37 121"
              : stage >= 4
              ? "M 94 138 L 53 89 L 17 104"
              : "M 94 138 L 57 97 L 24 112"
          }
          fill="none"
          stroke={palette.scaleLight}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.82"
        />
        <path
          d={
            stage === 1
              ? "M 57 108 L 59 98 L 65 107 Z"
              : stage >= 4
              ? "M 47 90 L 50 75 L 59 89 Z"
              : "M 52 98 L 55 85 L 63 97 Z"
          }
          fill={palette.hornLight}
        />
        {stage === 5 && detail !== "icon" && (
          <g fill={haloAccent}>
            <path d="M 14 103 L 2 104 L 12 113 Z" />
            <path d="M 22 146 L 10 153 L 23 157 Z" />
          </g>
        )}
      </g>
    );
  };

  const renderHorns = () => {
    const drawHorn = (side: "left" | "right") => {
      const mirror = side === "right" ? "translate(260 0) scale(-1 1)" : undefined;
      return (
        <g transform={mirror}>
          {stage === 1 ? (
            <>
              <path
                d="M 105 58 C 97 44, 88 33, 76 28 C 88 26, 104 36, 115 54 Z"
                fill={palette.hornMain}
              />
              <path
                d="M 105 58 C 98 46, 90 36, 79 30 C 87 33, 96 43, 104 56 Z"
                fill={palette.hornLight}
              />
            </>
          ) : stage === 2 || stage === 3 ? (
            <>
              <path
                d="M 106 58 C 95 39, 82 22, 64 14 C 81 14, 101 27, 116 53 Z"
                fill={palette.hornMain}
              />
              <path
                d="M 106 58 C 97 41, 84 26, 68 17 C 79 21, 93 36, 104 55 Z"
                fill={palette.hornLight}
              />
              <path
                d="M 88 34 L 101 38 M 94 44 L 108 48"
                stroke={palette.hornShade}
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.6"
              />
              {stage === 3 && (
                <path
                  d="M 90 42 L 110 47"
                  stroke="#B36D10"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
              )}
            </>
          ) : (
            <>
              <path
                d="M 106 58 C 94 37, 80 19, 58 10 C 77 10, 99 24, 116 52 Z"
                fill={palette.hornMain}
              />
              <path
                d="M 106 58 C 95 40, 82 23, 63 13 C 76 17, 92 32, 104 55 Z"
                fill={palette.hornLight}
              />
              <path
                d="M 88 35 L 58 34 L 93 46 Z"
                fill={palette.hornMain}
              />
              <path
                d="M 86 35 L 62 35 L 88 40 Z"
                fill={palette.hornLight}
              />
              <path
                d="M 91 42 L 111 47"
                stroke={stage === 5 ? haloAccent : "#A91D24"}
                strokeWidth="4"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    };
    return (
      <g>
        {drawHorn("left")}
        {drawHorn("right")}
      </g>
    );
  };

  const renderTemporalFin = (side: "left" | "right") => {
    const mirror = side === "right" ? "translate(260 0) scale(-1 1)" : undefined;
    return (
      <g transform={mirror}>
        {stage >= 4 ? (
          <>
            <path
              d="M 89 82 L 46 72 L 60 88 L 44 98 L 66 102 L 88 99 Z"
              fill={palette.scaleShadow}
            />
            <path
              d="M 87 86 L 56 80 L 66 90 L 56 96 L 86 96 Z"
              fill={palette.membraneMain}
            />
          </>
        ) : (
          <>
            <path
              d="M 89 84 L 54 78 L 66 94 L 58 102 L 88 100 Z"
              fill={palette.scaleShadow}
            />
            <path
              d="M 87 88 L 63 85 L 71 95 L 86 96 Z"
              fill={palette.scaleLight}
              opacity="0.72"
            />
          </>
        )}
      </g>
    );
  };

  const renderMouth = () => {
    if (isHappyEyes || isFlameMood) {
      return (
        <g ref={speakMouthRef}>
          <path
            d="M 115 109 Q 130 126 145 109 Q 130 113 115 109 Z"
            fill="#102C21"
          />
          <path
            d="M 122 117.5 Q 130 121.5 138 117.5 Q 130 114.5 122 117.5 Z"
            fill="#E06C76"
          />
          <path d="M 119.5 110.2 L 122 114.5 L 124.5 110.8 Z" fill="#FFFDF6" />
          <path d="M 140.5 110.2 L 138 114.5 L 135.5 110.8 Z" fill="#FFFDF6" />
        </g>
      );
    }
    if (isSkepticalOrWince) {
      return (
        <g ref={winceMouthRef}>
          <path
            d="M 119 114.5 C 125 110.5, 134 110.5, 141.5 114.2"
            fill="none"
            stroke={palette.featureInk}
            strokeWidth="2.9"
            strokeLinecap="round"
          />
          <path
            d="M 139.5 111.5 L 143 115.2"
            fill="none"
            stroke={palette.featureInk}
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      );
    }
    if (isSleeping) {
      return (
        <path
          d="M 124 112 Q 130 115 136 112"
          fill="none"
          stroke={palette.featureInk}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.75"
        />
      );
    }
    if (isFocused) {
      return (
        <path
          d="M 121 112.5 Q 130 111.2 139 112.2"
          fill="none"
          stroke={palette.featureInk}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      );
    }
    return (
      <g ref={speakMouthRef}>
        <path
          d={
            isGreeting
              ? "M 117 110 Q 130 120 144 108"
              : "M 119 111 Q 131 118 143 109"
          }
          fill="none"
          stroke={palette.featureInk}
          strokeWidth="2.9"
          strokeLinecap="round"
        />
      </g>
    );
  };

  return (
    <svg
      viewBox="0 0 260 260"
      role="img"
      aria-hidden="true"
      data-dragon-vector-stage={stage}
      data-dragon-vector-mood={mood}
      data-dragon-emotion={emotion}
      className={cn(
        "h-full w-full overflow-visible select-none",
        locked && "brightness-90 saturate-[0.55] opacity-80",
        className
      )}
    >
      <defs>
        <clipPath id={`${uid}-eye-l`}>
          <path d="M 93 90 C 93 79, 102 74, 112 76 C 120 78, 123 84, 123 91 C 123 100, 116 105, 107 105 C 98 105, 93 99, 93 90 Z" />
        </clipPath>
        <clipPath id={`${uid}-eye-r`}>
          <path d="M 167 90 C 167 79, 158 74, 148 76 C 140 78, 137 84, 137 91 C 137 100, 144 105, 153 105 C 162 105, 167 99, 167 90 Z" />
        </clipPath>
        <clipPath id={`${uid}-crest`}>
          <polygon points="130,49 134,56.5 130,64 126,56.5" />
        </clipPath>
        <clipPath id={`${uid}-head-clip`}>
          <path d="M 130 44 C 153 44, 171 58, 176 79 C 179 94, 172 110, 159 120 L 142 132 C 135 135, 125 135, 118 132 L 101 120 C 88 110, 81 94, 84 79 C 89 58, 107 44, 130 44 Z" />
        </clipPath>
        <clipPath id={`${uid}-torso-clip`}>
          <path d="M 111 128 L 149 128 C 163 144, 167 174, 157 199 C 149 211, 111 211, 103 199 C 93 174, 97 144, 111 128 Z" />
        </clipPath>
        <linearGradient id={`${uid}-crimson`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#C42B37" />
          <stop offset="100%" stopColor="#7A121F" />
        </linearGradient>
        <linearGradient
          id={`${uid}-val-sheen`}
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="38%" stopColor="#FFF7D6" stopOpacity="0.88" />
          <stop offset="56%" stopColor="#6EE7B7" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 1. Ombre de contact au sol */}
      {detail !== "icon" && (
        <ellipse
          ref={shadowRef}
          cx="130"
          cy="230"
          rx="48"
          ry="8.5"
          fill="#061811"
          opacity="0.24"
        />
      )}

      {/* 1b. Ondes concentriques de lueur de validation (émeraude-or, nettes et non floutées) */}
      {detail === "full" && (
        <>
          <g ref={validationRingRef} opacity="0">
            <circle
              cx="130"
              cy="128"
              r="78"
              fill="none"
              stroke="#34D399"
              strokeWidth="2.6"
            />
            <circle
              cx="130"
              cy="128"
              r="68"
              fill="none"
              stroke={palette.crestGold}
              strokeWidth="1.5"
              strokeDasharray="10 8"
            />
          </g>
          <circle
            ref={validationOuterRingRef}
            cx="130"
            cy="128"
            r="74"
            fill="none"
            stroke="#6EE7B7"
            strokeWidth="1.5"
            opacity="0"
          />
          <circle
            ref={failureRingRef}
            cx="130"
            cy="104"
            r="58"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2"
            opacity="0"
          />
        </>
      )}

      {/* 2. Astrolabe céleste gravé en rotation lente (Stade V ou Halo) */}
      {showHalo && detail !== "icon" && (
        <g ref={astrolabeRef} opacity={highlightSlot === "halo" ? 1 : 0.88}>
          <circle
            cx="130"
            cy="92"
            r="80"
            fill="none"
            stroke={haloAccent}
            strokeWidth={highlightSlot === "halo" ? 2.6 : 1.7}
            strokeDasharray="12 6"
          />
          <circle
            cx="130"
            cy="92"
            r="70"
            fill="none"
            stroke={haloAccent}
            strokeWidth="1"
            opacity="0.5"
          />
          {[
            [130, 12],
            [210, 92],
            [130, 172],
            [50, 92],
          ].map(([cx, cy], idx) => (
            <polygon
              key={idx}
              points={`${cx},${cy - 6} ${cx + 2.4},${cy} ${cx},${cy + 6} ${cx - 2.4},${cy}`}
              fill={haloAccent}
            />
          ))}
        </g>
      )}

      {/* 2b. Cadre optique sobre en état Concentration */}
      {detail === "full" && isFocused && (
        <g
          ref={focusReticleRef}
          fill="none"
          stroke={palette.scaleLight}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.45"
        >
          <path d="M 52 54 L 52 44 L 62 44" />
          <path d="M 208 54 L 208 44 L 198 44" />
          <path d="M 52 134 L 52 144 L 62 144" />
          <path d="M 208 134 L 208 144 L 198 144" />
        </g>
      )}

      {/* 2c. Rayons géométriques de validation en état Succès / Validation */}
      {detail === "full" && (
        <g
          ref={successRaysRef}
          fill="none"
          stroke={palette.crestGold}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity={isHappyEyes ? "0.5" : "0"}
        >
          <path d="M 130 14 L 130 24" />
          <path d="M 62 34 L 70 42" />
          <path d="M 198 34 L 190 42" />
          <path d="M 30 92 L 41 92" />
          <path d="M 230 92 L 219 92" />
        </g>
      )}

      {/* =================================================================
          3. CORPS ARTICULÉ ÉLANCÉ & ASSURÉ
         ================================================================= */}
      <g ref={rigRootRef} transform={`translate(0 ${palette.hoverOffset})`}>
        {showRoyalCape && detail !== "icon" && (
          <g ref={capeRef}>
            <path
              d="M 96 138 L 70 218 L 130 206 L 190 218 L 164 138 Z"
              fill={`url(#${uid}-crimson)`}
            />
            <path
              d="M 73 210 L 130 199 L 187 210"
              fill="none"
              stroke="#F0B932"
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* 3b. Queue nerveuse en S + crêtes dorsales + pointe lance dorée */}
        <g ref={tailRef}>
          <path
            d={
              stage >= 3
                ? "M 155 186 C 180 198, 208 188, 222 162 C 218 158, 212 160, 208 165 C 196 177, 178 181, 159 172 Z"
                : "M 155 186 C 176 196, 200 188, 211 167 C 207 164, 202 165, 199 169 C 189 179, 174 182, 159 174 Z"
            }
            fill={palette.scaleShadow}
          />
          <path
            d={
              stage >= 3
                ? "M 161 177 C 180 183, 199 176, 212 163 C 204 176, 184 186, 162 182 Z"
                : "M 161 178 C 177 183, 193 177, 203 167 C 195 178, 179 186, 162 182 Z"
            }
            fill={palette.scaleMain}
          />
          {stage >= 2 && detail !== "icon" && (
            <g fill={palette.hornMain}>
              <polygon points="176,177 181,168 186,175" />
              <polygon points="190,172 196,162 200,170" />
            </g>
          )}
          <g ref={tailTipRef}>
            <polygon
              points={
                stage >= 3
                  ? "226,149 224,167 215,163 209,157"
                  : "215,155 213,170 206,167 200,162"
              }
              fill={palette.hornMain}
            />
            <polygon
              points={
                stage >= 3
                  ? "226,149 220,161 209,157"
                  : "215,155 210,165 200,162"
              }
              fill={palette.hornLight}
            />
          </g>
        </g>

        {/* 3c. Ailes aérodynamiques articulées */}
        <g ref={leftWingRef}>
          <g transform={wingLeftScale}>{renderWing("left")}</g>
        </g>
        <g ref={rightWingRef}>
          <g transform={wingRightScale}>{renderWing("right")}</g>
        </g>

        {/* 3d. Jambes athlétiques & pieds griffus */}
        <g ref={leftFootRef}>
          <path
            d="M 101 184 C 92 192, 92 206, 102 212 L 118 206 L 114 186 Z"
            fill={palette.scaleShadow}
          />
          <path
            d="M 88 216 C 90 207, 100 203, 114 205 L 122 214 C 115 220, 96 221, 88 216 Z"
            fill={palette.scaleDeep}
          />
          <g fill={palette.bellyLight}>
            <polygon points="89,214 83,219 92,218" />
            <polygon points="97,216 94,222 102,220" />
            <polygon points="106,216 105,222 112,220" />
          </g>
        </g>
        <g ref={rightFootRef}>
          <path
            d="M 159 184 C 168 192, 168 206, 158 212 L 142 206 L 146 186 Z"
            fill={palette.scaleShadow}
          />
          <path
            d="M 172 216 C 170 207, 160 203, 146 205 L 138 214 C 145 220, 164 221, 172 216 Z"
            fill={palette.scaleDeep}
          />
          <g fill={palette.bellyLight}>
            <polygon points="171,214 177,219 168,218" />
            <polygon points="163,216 166,222 158,220" />
            <polygon points="154,216 155,222 148,220" />
          </g>
        </g>

        {/* 3e. Torse élancé & poitrail en chevrons ivoire + balayage de validation découpé */}
        <g ref={torsoBreathRef}>
          <g transform={torsoScale}>
            <path
              d="M 111 128 L 149 128 C 163 144, 167 174, 157 199 C 149 211, 111 211, 103 199 C 93 174, 97 144, 111 128 Z"
              fill={palette.scaleMain}
            />
            <path
              d="M 149 128 C 163 144, 167 174, 157 199 C 151 207, 142 209, 132 209 C 147 202, 154 184, 154 160 C 154 146, 152 135, 149 128 Z"
              fill={palette.scaleShadow}
              opacity="0.72"
            />
            <path
              d="M 112 139 L 148 139 C 154 156, 153 182, 144 198 L 130 205 L 116 198 C 107 182, 106 156, 112 139 Z"
              fill={palette.bellyLight}
            />
            <path
              d="M 112 184 L 130 193 L 148 184 L 144 198 L 130 205 L 116 198 Z"
              fill={palette.bellyShade}
            />
            <g
              fill="none"
              stroke={palette.bellyLine}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M 112 154 L 130 162 L 148 154" />
              <path d="M 110 169 L 130 177 L 150 169" />
              <path d="M 113 184 L 130 192 L 147 184" />
            </g>
            {/* Lueur de validation glissante découpée au contour exact du torse */}
            {detail === "full" && (
              <g clipPath={`url(#${uid}-torso-clip)`}>
                <g ref={bodyValidationSheenRef} opacity="0">
                  <polygon
                    points="96,120 128,120 100,222 68,222"
                    fill={`url(#${uid}-val-sheen)`}
                  />
                </g>
              </g>
            )}
          </g>
        </g>

        <polygon
          points="106,133 130,143 154,133 148,131 112,131"
          fill={palette.scaleDeep}
          opacity="0.42"
        />

        {showRoyalMantle && (
          <g>
            <path
              d="M 95 134 L 130 144 L 165 134 L 173 150 L 130 160 L 87 150 Z"
              fill={`url(#${uid}-crimson)`}
            />
            <path
              d="M 89 148 L 130 158 L 171 148"
              fill="none"
              stroke="#F0B932"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showScarf && (
          <g opacity={highlightSlot === "scarf" ? 1 : 0.98}>
            <g ref={scarfTailsRef}>
              <path
                d="M 108 140 L 101 174 L 116 177 L 121 144 Z"
                fill={`url(#${uid}-crimson)`}
              />
              <path
                d="M 104 159 L 117 162 M 102 167 L 115 170"
                stroke="#F0B932"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>
            <path
              d="M 100 132 L 130 142 L 160 132 L 164 146 L 130 155 L 96 146 Z"
              fill={`url(#${uid}-crimson)`}
            />
            <path
              d="M 101 141 L 130 150 L 159 141"
              fill="none"
              stroke="#F0B932"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {highlightSlot === "scarf" && (
              <ellipse
                cx="130"
                cy="143"
                rx="36"
                ry="14"
                fill="none"
                stroke={haloAccent}
                strokeWidth="2.2"
                strokeDasharray="5 4"
              />
            )}
          </g>
        )}

        {showGem && (
          <g>
            <polygon
              points="130,141 139,152 130,163 121,152"
              fill="#F0B932"
            />
            <polygon
              points="130,144 136.5,152 130,160 123.5,152"
              fill={gemAccent}
            />
            <polygon
              points="130,144.5 133,151 130,152.5 127,151"
              fill="#FFFFFF"
              opacity="0.78"
            />
            {/* Éclat de validation en étoile fine sur la gemme thoracique */}
            {detail === "full" && (
              <g ref={gemFlareRef} opacity="0">
                <polygon
                  points="130,136 132,150 146,152 132,154 130,168 128,154 114,152 128,150"
                  fill="#FFFBEB"
                />
              </g>
            )}
            {highlightSlot === "gem" && (
              <circle
                cx="130"
                cy="152"
                r="15"
                fill="none"
                stroke={haloAccent}
                strokeWidth="2.2"
                strokeDasharray="5 3"
              />
            )}
          </g>
        )}

        {/* 3i. Avant-bras & serres fines articulées */}
        <g ref={leftArmRef}>
          <path
            d="M 104 148 L 86 164 L 92 174 L 106 164 Z"
            fill={palette.scaleLight}
          />
          <path
            d="M 104 152 L 89 166 L 94 173 L 106 164 Z"
            fill={palette.scaleMain}
          />
          <g fill={palette.bellyLight}>
            <polygon points="86,164 82,169 89,169" />
            <polygon points="89,170 87,176 93,174" />
          </g>
        </g>
        <g ref={rightArmRef}>
          <path
            d="M 156 148 L 174 164 L 168 174 L 154 164 Z"
            fill={palette.scaleMain}
          />
          <g fill={palette.bellyLight}>
            <polygon points="174,164 178,169 171,169" />
            <polygon points="171,170 173,176 167,174" />
          </g>
        </g>

        {/* =================================================================
            4. TÊTE SCULPTÉE FAÇON DUOLINGO (GÉOMÉTRIQUE, ADULTE, EXPRESSIVE)
           ================================================================= */}
        <g ref={headRef} transform={staticHeadTransform}>
          <g ref={leftFinRef}>{renderTemporalFin("left")}</g>
          <g ref={rightFinRef}>{renderTemporalFin("right")}</g>
          {renderHorns()}

          <path
            d="M 130 44 C 153 44, 171 58, 176 79 C 179 94, 172 110, 159 120 L 142 132 C 135 135, 125 135, 118 132 L 101 120 C 88 110, 81 94, 84 79 C 89 58, 107 44, 130 44 Z"
            fill={palette.scaleMain}
          />
          <path
            d="M 174 82 C 177 96, 171 111, 159 120 L 142 132 C 135 135, 125 135, 118 132 L 101 120 C 96 116, 92 111, 89 106 C 103 119, 121 126, 141 122 C 159 118, 171 103, 174 82 Z"
            fill={palette.scaleShadow}
            opacity="0.58"
          />
          <path
            d="M 130 66 C 141 66, 146 69, 156 68 C 167 68, 173 78, 172 91 C 171 103, 162 111, 150 111 C 142 111, 137 107, 130 107 C 123 107, 118 111, 110 111 C 98 111, 89 103, 88 91 C 87 78, 93 68, 104 68 C 114 69, 119 66, 130 66 Z"
            fill={palette.scaleLight}
            opacity="0.52"
          />
          <polygon
            points="130,48 148,57 130,66 112,57"
            fill={palette.scaleLight}
            opacity="0.55"
          />

          {/* Lueur de validation glissante découpée au contour exact du crâne */}
          {detail === "full" && (
            <g clipPath={`url(#${uid}-head-clip)`}>
              <g ref={headValidationSheenRef} opacity="0">
                <polygon
                  points="92,38 124,38 96,142 64,142"
                  fill={`url(#${uid}-val-sheen)`}
                />
              </g>
            </g>
          )}

          {/* 4d. Losange héraldique doré frontal + éclat glissant & étoile de validation */}
          <polygon
            points="130,49 134,56.5 130,64 126,56.5"
            fill={palette.crestGold}
          />
          {detail === "full" && (
            <>
              <g clipPath={`url(#${uid}-crest)`}>
                <g ref={crestSheenRef} opacity="0">
                  <line
                    x1="124"
                    y1="61"
                    x2="136"
                    y2="51"
                    stroke="#FFFFFF"
                    strokeWidth="2.8"
                  />
                </g>
              </g>
              <g ref={crestFlareRef} opacity="0">
                <polygon
                  points="130,42 131.8,54.7 144.5,56.5 131.8,58.3 130,71 128.2,58.3 115.5,56.5 128.2,54.7"
                  fill="#FFFBEB"
                />
              </g>
            </>
          )}

          {showCrown && (
            <g>
              <path
                d="M 110 49 L 106 30 L 120 39 L 130 22 L 140 39 L 154 30 L 150 49 Q 130 53 110 49 Z"
                fill={palette.hornMain}
              />
              <path
                d="M 110 49 L 107 33 L 119 41 L 129 25 L 130 50 Z"
                fill={palette.hornLight}
                opacity="0.62"
              />
              <polygon
                points="130,33 134.5,40 130,47 125.5,40"
                fill={stage === 5 ? gemAccent : "#B91C1C"}
              />
              {highlightSlot === "crown" && (
                <ellipse
                  cx="130"
                  cy="38"
                  rx="31"
                  ry="17"
                  fill="none"
                  stroke={haloAccent}
                  strokeWidth="2.2"
                  strokeDasharray="5 4"
                />
              )}
            </g>
          )}

          {/* 4f. Yeux expressifs en bouclier arrondi (clignements vivants + paupières hautes & basses) */}
          {isHappyEyes ? (
            <g>
              <g
                ref={happyEyesRef}
                fill="none"
                stroke={palette.featureInk}
                strokeWidth="4.1"
                strokeLinecap="round"
              >
                <path d="M 94 93 Q 108 77 122 92" />
                <path d="M 138 92 Q 152 77 166 93" />
              </g>
              <g
                fill="none"
                stroke={palette.featureInk}
                strokeWidth="3.1"
                strokeLinecap="round"
              >
                <g ref={leftBrowRef} transform={staticLeftBrowTransform}>
                  <path d="M 95 73 Q 107 69 119 74" />
                </g>
                <g ref={rightBrowRef} transform={staticRightBrowTransform}>
                  <path d="M 165 73 Q 153 69 141 74" />
                </g>
              </g>
            </g>
          ) : isSleeping ? (
            <g
              fill="none"
              stroke={palette.featureInk}
              strokeWidth="3.4"
              strokeLinecap="round"
            >
              <path d="M 95 92 Q 108 100 121 92" />
              <path d="M 139 92 Q 152 100 165 92" />
            </g>
          ) : (
            <g>
              {/* Œil gauche */}
              <path
                d="M 93 90 C 93 79, 102 74, 112 76 C 120 78, 123 84, 123 91 C 123 100, 116 105, 107 105 C 98 105, 93 99, 93 90 Z"
                fill="#FFFFFF"
              />
              <g clipPath={`url(#${uid}-eye-l)`}>
                <g ref={leftPupilRef}>
                  <circle cx="109" cy="91" r="9.6" fill={palette.irisDeep} />
                  <path
                    d="M 102 94 A 8 8 0 0 0 116 94 A 8 5.2 0 0 1 102 94 Z"
                    fill={palette.irisGlow}
                  />
                  <circle cx="109" cy="90.5" r="5.5" fill="#04110C" />
                  <circle
                    ref={leftCatchlightRef}
                    cx="105.2"
                    cy="86.2"
                    r="3.1"
                    fill="#FFFFFF"
                  />
                </g>
                <rect
                  ref={leftLidRef}
                  x="90"
                  y="73"
                  width="36"
                  height={staticLeftLid}
                  fill={palette.scaleMain}
                />
                <rect
                  ref={leftLowerLidRef}
                  x="90"
                  y={staticLeftLowerLidY}
                  width="36"
                  height="14"
                  fill={palette.scaleLight}
                />
                <path
                  ref={leftLidCreaseRef}
                  d="M 95 93 Q 108 98 121 93"
                  fill="none"
                  stroke={palette.featureInk}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  opacity="0"
                />
              </g>
              <path
                d="M 93 86 C 97 75, 116 74, 123 85"
                fill="none"
                stroke={palette.featureInk}
                strokeWidth="2.8"
                strokeLinecap="round"
              />

              {/* Œil droit */}
              <path
                d="M 167 90 C 167 79, 158 74, 148 76 C 140 78, 137 84, 137 91 C 137 100, 144 105, 153 105 C 162 105, 167 99, 167 90 Z"
                fill="#FFFFFF"
              />
              <g clipPath={`url(#${uid}-eye-r)`}>
                <g ref={rightPupilRef}>
                  <circle cx="151" cy="91" r="9.6" fill={palette.irisDeep} />
                  <path
                    d="M 144 94 A 8 8 0 0 0 158 94 A 8 5.2 0 0 1 144 94 Z"
                    fill={palette.irisGlow}
                  />
                  <circle cx="151" cy="90.5" r="5.5" fill="#04110C" />
                  <circle
                    ref={rightCatchlightRef}
                    cx="147.2"
                    cy="86.2"
                    r="3.1"
                    fill="#FFFFFF"
                  />
                </g>
                <rect
                  ref={rightLidRef}
                  x="134"
                  y="73"
                  width="36"
                  height={staticRightLid}
                  fill={palette.scaleMain}
                />
                <rect
                  ref={rightLowerLidRef}
                  x="134"
                  y={staticRightLowerLidY}
                  width="36"
                  height="14"
                  fill={palette.scaleLight}
                />
                <path
                  ref={rightLidCreaseRef}
                  d="M 139 93 Q 152 98 165 93"
                  fill="none"
                  stroke={palette.featureInk}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  opacity="0"
                />
              </g>
              <path
                d="M 137 85 C 144 74, 163 75, 167 86"
                fill="none"
                stroke={palette.featureInk}
                strokeWidth="2.8"
                strokeLinecap="round"
              />

              {/* Arcades sourcilières articulées indépendamment */}
              <g
                fill="none"
                stroke={palette.featureInk}
                strokeWidth="3.2"
                strokeLinecap="round"
              >
                <g ref={leftBrowRef} transform={staticLeftBrowTransform}>
                  <path
                    d={
                      isSkepticalOrWince
                        ? "M 95 75 L 119 75"
                        : "M 95 74 L 119 75.5"
                    }
                    opacity={isFocused || isSkepticalOrWince || isFlameMood ? 1 : 0.85}
                  />
                </g>
                <g ref={rightBrowRef} transform={staticRightBrowTransform}>
                  <path
                    d={
                      isSkepticalOrWince
                        ? "M 141 75 Q 153 67 166 72"
                        : "M 165 74 L 141 75.5"
                    }
                    opacity={isFocused || isSkepticalOrWince || isFlameMood ? 1 : 0.85}
                  />
                </g>
              </g>
            </g>
          )}

          {showGlasses && (
            <g>
              <circle
                cx="108"
                cy="91"
                r="18"
                fill="rgba(255,250,235,0.12)"
                stroke="#D99A22"
                strokeWidth="2.5"
              />
              <circle
                cx="152"
                cy="91"
                r="18"
                fill="rgba(255,250,235,0.12)"
                stroke="#D99A22"
                strokeWidth="2.5"
              />
              <path
                d="M 126 89 L 134 89"
                stroke="#D99A22"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              {detail !== "icon" && (
                <g ref={glassesSheenRef} opacity="0.58">
                  <path
                    d="M 97 83 L 103 78"
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 141 83 L 147 78"
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>
          )}

          <polygon
            points="124.5,101 126.5,105.5 123.5,105"
            fill={palette.featureInk}
            opacity="0.78"
          />
          <polygon
            points="135.5,101 136.5,105 133.5,105.5"
            fill={palette.featureInk}
            opacity="0.78"
          />
          {renderMouth()}

          {detail === "full" && isFlameMood && (
            <g ref={flameRef}>
              <path
                d="M 130 118 L 120 138 L 130 156 L 140 138 Z"
                fill="#EA580C"
              />
              <path
                d="M 130 121 L 123.5 137 L 130 149 L 136.5 137 Z"
                fill="#FACC15"
              />
              <path
                d="M 130 125 L 127 136 L 130 142 L 133 136 Z"
                fill="#FFFBEB"
              />
            </g>
          )}
        </g>
      </g>

      {/* 5. Éclats géométriques fins sur Succès / Validation */}
      {detail === "full" && (
        <g ref={sparkClusterRef} opacity={isHappyEyes ? "0.9" : "0"}>
          {[
            { x: 44, y: 52, s: 1.0, fill: "#F7D35C" },
            { x: 216, y: 46, s: 0.88, fill: haloAccent },
            { x: 34, y: 126, s: 0.7, fill: "#34D399" },
            { x: 224, y: 122, s: 0.74, fill: "#F97316" },
            { x: 76, y: 26, s: 0.56, fill: "#34D399" },
            { x: 184, y: 24, s: 0.58, fill: "#F7D35C" },
          ].map((sp, i) => (
            <polygon
              key={i}
              transform={`translate(${sp.x} ${sp.y}) scale(${sp.s})`}
              points="0,-8 2.2,-2.2 8,0 2.2,2.2 0,8 -2.2,2.2 -8,0 -2.2,-2.2"
              fill={sp.fill}
            />
          ))}
        </g>
      )}

      {/* 5b. Repère géométrique correctif sobre en état Échec */}
      {detail === "full" && isSkepticalOrWince && (
        <g
          ref={failureAccentRef}
          fill="none"
          stroke="#F59E0B"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.72"
        >
          <path d="M 186 58 L 194 64 L 186 70" />
          <path d="M 195 55 L 204 64 L 195 73" stroke="#E11D48" opacity="0.88" />
        </g>
      )}

      {/* 6. Glyphes Zzz sobres en Repos */}
      {detail === "full" && isSleeping && (
        <g
          ref={sleepZRef}
          fill={palette.crestGold}
          fontFamily="ui-monospace, SFMono-Regular, monospace"
          fontWeight="600"
        >
          <text x="176" y="64" fontSize="13">
            z
          </text>
          <text x="189" y="50" fontSize="16" opacity="0.7">
            Z
          </text>
        </g>
      )}

      {/* 7. Cristaux d'Ascension en orbite géométrique (Niveau 23+) */}
      {crystalCount > 0 && (
        <g ref={ascensionRingRef}>
          {Array.from({ length: crystalCount }, (_, i) => {
            const angle = (i / crystalCount) * Math.PI * 2;
            const cx = 130 + Math.cos(angle) * 106;
            const cy = 128 + Math.sin(angle) * 106;
            return (
              <polygon
                key={i}
                points={`${cx},${cy - 5.5} ${cx + 3.8},${cy} ${cx},${cy + 5.5} ${cx - 3.8},${cy}`}
                fill="#F7D35C"
              />
            );
          })}
        </g>
      )}
    </svg>
  );
};

export default DragonVectorMascot;
