// src/components/mascot/DawJangDragonPuppet.tsx
// Moteur Marionnette Dragon DawJang 100 % Open-Source (zéro Rive WASM, zéro filigrane, 0 €).
// Assemble les 13 pièces anatomiques WebP haute résolution + visage SVG vivant (yeux clippés,
// sourcils, 7 visèmes de bouche, souffle de feu, gemme, auréole Céleste, particules locales)
// pilotés par GSAP 3.15 + ressorts Framer Motion 12 + pause automatique hors écran.

import React, { useEffect, useId, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import {
  ChestGem,
  CrownShape,
  FarArmShape,
  FarWingShape,
  HeadShape,
  HeldChecklist,
  HeldTrophy,
  NearArmShape,
  NearWingShape,
  ScarfShape,
  StethoscopeShape,
  TailShape,
  TorsoShape,
  TrumpetArm,
  TrumpetShape,
} from "@/components/mascot/DragonVectorParts";
import {
  createDragonRigTimeline,
  playDragonTapReaction,
  STAGE_WING_SCALES,
  type DragonRigRefs,
  type NormalizedDragonStance,
} from "@/lib/dragonChoreography";
import { playDragonSound } from "@/lib/dragonAudio";
import {
  normalizeDragonStance,
  type DragonMood,
  type DragonProp,
  type DragonStageNumber,
} from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export const DRAGON_STATIC_HERO_SRC = "/images/dragon-v2-hero.webp";

export interface DawJangDragonPuppetProps {
  stage: DragonStageNumber;
  /** Rangs d'Ascension au-delà du stade 5 : une gemme en orbite par rang (plafond visuel 8) */
  ascension?: number;
  mood: DragonMood;
  prop?: DragonProp;
  isSpeaking?: boolean;
  triggerType?: "react" | "fanfare" | "wrong";
  burstNonce?: number;
  lookX?: number;
  lookY?: number;
  accentHex?: string;
  interactive?: boolean;
  locked?: boolean;
  /** Désactive les micro-comportements autonomes et le suivi pointeur sur les miniatures xs/sm */
  compact?: boolean;
  className?: string;
  onTap?: () => void;
  onRuntimeChange?: (mode: "rive" | "vector") => void;
}

type MouthViseme = "smile" | "focus" | "openJoy" | "fireRoar" | "wince" | "puff" | "talkMid";

function resolveBaseMouth(stance: NormalizedDragonStance, prop: DragonProp): MouthViseme {
  if (prop === "trumpet") return "puff";
  switch (stance) {
    case "streakFire":
      return "fireRoar";
    case "celebrate":
    case "levelUp":
    case "greeting":
      return "openJoy";
    case "wrongWince":
      return "wince";
    case "focus":
    case "forging":
    case "skeptical":
    case "resting":
      return "focus";
    default:
      return "smile";
  }
}

export const DawJangDragonPuppet: React.FC<DawJangDragonPuppetProps> = ({
  stage,
  ascension = 0,
  mood,
  prop = "none",
  isSpeaking = false,
  burstNonce = 0,
  lookX = 0,
  lookY = 0,
  accentHex = "#28BE80",
  interactive = false,
  locked = false,
  compact = false,
  className,
  onTap,
  onRuntimeChange,
}) => {
  const uid = useId().replace(/:/g, "");
  const reducedMotion = Boolean(useReducedMotion());
  const stance: NormalizedDragonStance = normalizeDragonStance(mood);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [talkOpen, setTalkOpen] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const bodyRef = useRef<SVGGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const torsoRef = useRef<SVGGElement | null>(null);
  const nearWingRef = useRef<SVGGElement | null>(null);
  const farWingRef = useRef<SVGGElement | null>(null);
  const nearArmRef = useRef<SVGGElement | null>(null);
  const farArmRef = useRef<SVGGElement | null>(null);
  const tailRef = useRef<SVGGElement | null>(null);
  const leftBrowRef = useRef<SVGGElement | null>(null);
  const rightBrowRef = useRef<SVGGElement | null>(null);
  const leftUpperLidRef = useRef<SVGGElement | null>(null);
  const rightUpperLidRef = useRef<SVGGElement | null>(null);
  const leftPupilRef = useRef<SVGGElement | null>(null);
  const rightPupilRef = useRef<SVGGElement | null>(null);
  const fireBreathRef = useRef<SVGGElement | null>(null);
  const haloRef = useRef<SVGGElement | null>(null);
  const auraRef = useRef<SVGGElement | null>(null);
  const shadowRef = useRef<SVGGElement | null>(null);
  const propFrontRef = useRef<SVGGElement | null>(null);
  const scarfRef = useRef<SVGGElement | null>(null);
  const sparkGroupRef = useRef<SVGGElement | null>(null);
  const zzzGroupRef = useRef<SVGGElement | null>(null);

  const onRuntimeChangeRef = useRef(onRuntimeChange);
  onRuntimeChangeRef.current = onRuntimeChange;

  // Ressorts Framer Motion pour inclinaison corporelle subtile au pointeur (jamais un suivi rigide des pupilles)
  const rawTilt = useMotionValue(0);
  const rawShiftX = useMotionValue(0);
  const rawShiftY = useMotionValue(0);
  const springTilt = useSpring(rawTilt, { stiffness: 130, damping: 16 });
  const springShiftX = useSpring(rawShiftX, { stiffness: 130, damping: 18 });
  const springShiftY = useSpring(rawShiftY, { stiffness: 130, damping: 18 });

  useEffect(() => {
    onRuntimeChangeRef.current?.("vector");
  }, []);

  // Pause propre hors viewport (IntersectionObserver) et onglet masqué (visibilitychange)
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !containerRef.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { rootMargin: "80px" }
    );
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setTabVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Alternance organique des visèmes de parole lorsque isSpeaking est actif
  useEffect(() => {
    if (!isSpeaking || reducedMotion || !inView || !tabVisible) {
      setTalkOpen(false);
      return;
    }
    let open = true;
    setTalkOpen(true);
    const interval = setInterval(() => {
      open = !open;
      setTalkOpen(open);
    }, 155);
    return () => {
      clearInterval(interval);
      setTalkOpen(false);
    };
  }, [isSpeaking, reducedMotion, inView, tabVisible]);

  // Pilotage GSAP 3.15 corps entier + micro-comportements autonomes
  useEffect(() => {
    if (reducedMotion || !inView || !tabVisible) return;

    const refs: DragonRigRefs = {
      root: svgRef.current,
      body: bodyRef.current,
      head: headRef.current,
      torso: torsoRef.current,
      nearWing: nearWingRef.current,
      farWing: farWingRef.current,
      nearArm: nearArmRef.current,
      farArm: farArmRef.current,
      tail: tailRef.current,
      leftBrow: leftBrowRef.current,
      rightBrow: rightBrowRef.current,
      leftUpperLid: leftUpperLidRef.current,
      rightUpperLid: rightUpperLidRef.current,
      leftPupil: leftPupilRef.current,
      rightPupil: rightPupilRef.current,
      fireBreath: fireBreathRef.current,
      halo: haloRef.current,
      aura: auraRef.current,
      shadow: shadowRef.current,
      propFront: propFrontRef.current,
      scarf: scarfRef.current,
      sparkGroup: sparkGroupRef.current,
      zzzGroup: zzzGroupRef.current,
    };

    const cleanup = createDragonRigTimeline(refs, stance, {
      stage,
      isSpeaking,
      allowMicroBehaviors: !compact,
      isTrumpetProp: prop === "trumpet" || mood === "trumpetFanfare",
    });

    return cleanup;
  }, [stance, stage, isSpeaking, compact, prop, mood, reducedMotion, inView, tabVisible]);

  // Impulsion corporelle lorsque burstNonce s'incrémente
  const prevBurstRef = useRef(burstNonce);
  useEffect(() => {
    if (burstNonce === prevBurstRef.current || reducedMotion) return;
    prevBurstRef.current = burstNonce;
    playDragonTapReaction({
      root: svgRef.current,
      body: bodyRef.current,
      head: headRef.current,
      torso: torsoRef.current,
      nearWing: nearWingRef.current,
      farWing: farWingRef.current,
      nearArm: nearArmRef.current,
      farArm: farArmRef.current,
      tail: tailRef.current,
      leftBrow: leftBrowRef.current,
      rightBrow: rightBrowRef.current,
      leftUpperLid: leftUpperLidRef.current,
      rightUpperLid: rightUpperLidRef.current,
      leftPupil: leftPupilRef.current,
      rightPupil: rightPupilRef.current,
      fireBreath: fireBreathRef.current,
      halo: haloRef.current,
      aura: auraRef.current,
      shadow: shadowRef.current,
      propFront: propFrontRef.current,
      scarf: scarfRef.current,
      sparkGroup: sparkGroupRef.current,
      zzzGroup: zzzGroupRef.current,
    });
  }, [burstNonce, reducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || compact || reducedMotion || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    rawTilt.set(nx * 4.5);
    rawShiftX.set(nx * 4);
    rawShiftY.set(ny * 3);
  };

  const handlePointerLeave = () => {
    rawTilt.set(0);
    rawShiftX.set(0);
    rawShiftY.set(0);
  };

  const handleClick = () => {
    if (!interactive) return;
    playDragonSound("tap");
    if (!reducedMotion) {
      playDragonTapReaction({
        root: svgRef.current,
        body: bodyRef.current,
        head: headRef.current,
        torso: torsoRef.current,
        nearWing: nearWingRef.current,
        farWing: farWingRef.current,
        nearArm: nearArmRef.current,
        farArm: farArmRef.current,
        tail: tailRef.current,
        leftBrow: leftBrowRef.current,
        rightBrow: rightBrowRef.current,
        leftUpperLid: leftUpperLidRef.current,
        rightUpperLid: rightUpperLidRef.current,
        leftPupil: leftPupilRef.current,
        rightPupil: rightPupilRef.current,
        fireBreath: fireBreathRef.current,
        halo: haloRef.current,
        aura: auraRef.current,
        shadow: shadowRef.current,
        propFront: propFrontRef.current,
        scarf: scarfRef.current,
        sparkGroup: sparkGroupRef.current,
        zzzGroup: zzzGroupRef.current,
      });
    }
    onTap?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleClick();
    }
  };

  if (reducedMotion) {
    return (
      <div
        ref={containerRef}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        role={interactive ? "button" : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={interactive ? "Interagir avec le Dragon DawJang" : undefined}
        data-dragon-runtime="puppet"
        data-dragon-stance={stance}
        data-dragon-stage={stage}
        className={cn(
          "relative flex h-full w-full items-center justify-center select-none rounded-2xl",
          interactive && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          locked && "grayscale opacity-45 contrast-95",
          className
        )}
      >
        <img
          src={DRAGON_STATIC_HERO_SRC}
          alt={`Dragon DawJang Stade ${stage}`}
          draggable={false}
          loading="eager"
          decoding="async"
          className="h-full w-full object-contain select-none pointer-events-none"
        />
      </div>
    );
  }

  const wingScale = STAGE_WING_SCALES[stage] ?? 0.88;
  const showHappyEyes = stance === "celebrate" || stance === "levelUp";
  const baseMouth = resolveBaseMouth(stance, prop);
  const activeMouth: MouthViseme =
    talkOpen && baseMouth !== "fireRoar" && baseMouth !== "puff" ? "talkMid" : baseMouth;
  const showFireBreath = stance === "streakFire";
  const showCrown = stage >= 4 || prop === "crown";
  const showHalo = stage >= 5;
  const showScarf = stage >= 3;
  const showCrestGem = stage >= 2;
  const pupilOffsetX = Math.max(-5, Math.min(5, lookX * 5));
  const pupilOffsetY = Math.max(-4, Math.min(4, lookY * 4));

  const leftEyeClipId = `djp-left-eye-${uid}`;
  const rightEyeClipId = `djp-right-eye-${uid}`;
  const auraGradId = `djp-aura-${uid}`;
  const fireGradId = `djp-fire-${uid}`;
  const shadowGradId = `djp-shadow-${uid}`;
  const haloGlowId = `djp-halo-${uid}`;

  return (
    <motion.div
      ref={containerRef}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        interactive && !compact
          ? { rotate: springTilt, x: springShiftX, y: springShiftY }
          : undefined
      }
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? "Interagir avec le Dragon DawJang" : undefined}
      data-dragon-runtime="puppet"
      data-dragon-stance={stance}
      data-dragon-stage={stage}
      className={cn(
        "relative flex h-full w-full items-center justify-center select-none rounded-2xl",
        interactive &&
          "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        locked && "grayscale opacity-45 contrast-95",
        className
      )}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 500 500"
        overflow="visible"
        aria-hidden="true"
        className="h-full w-full block overflow-visible pointer-events-none"
      >
        <defs>
          <clipPath id={leftEyeClipId}>
            <ellipse cx="0" cy="0" rx="18" ry="22" />
          </clipPath>
          <clipPath id={rightEyeClipId}>
            <ellipse cx="0" cy="0" rx="13" ry="19" />
          </clipPath>
          <radialGradient id={auraGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.48" />
            <stop offset="55%" stopColor="#F5BD41" stopOpacity="0.16" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0B241A" stopOpacity="0.34" />
            <stop offset="72%" stopColor="#0B241A" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#0B241A" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={haloGlowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE27A" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#FFE27A" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={fireGradId} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#FFDC58" />
            <stop offset="55%" stopColor="#F57028" />
            <stop offset="100%" stopColor="#D9381E" />
          </linearGradient>
        </defs>

        {/* 1. Ombre douce au sol */}
        <g ref={shadowRef} transform="translate(242, 438)">
          <ellipse cx="0" cy="0" rx="86" ry="15" fill={`url(#${shadowGradId})`} />
        </g>

        {/* 2. Aura lumineuse liée au stade / thème actif */}
        <g ref={auraRef} transform="translate(242, 274)" opacity="0.22">
          <ellipse cx="0" cy="0" rx="146" ry="146" fill={`url(#${auraGradId})`} />
        </g>

        {/* 3. Corps articulé complet (ordre SVG : arrière -> avant) */}
        <g transform="translate(236, 324)">
          <g ref={bodyRef}>
            {/* Queue articulée (follow-through) */}
            <g ref={tailRef} transform="translate(-38, 56)">
              <TailShape />
            </g>

            {/* Aile droite (lointaine 3/4) */}
            <g
              ref={farWingRef}
              transform={`translate(46, -30) scale(${(wingScale * 0.95).toFixed(3)})`}
            >
              <FarWingShape />
            </g>

            {/* Aile gauche (avant 3/4) */}
            <g
              ref={nearWingRef}
              transform={`translate(-36, -26) scale(${wingScale.toFixed(3)})`}
            >
              <NearWingShape />
            </g>

            {/* Bras lointain (salut greeting, poing levé) */}
            {/* GSAP lit l'attribut transform des groupes animés et l'écrase (x:0/y:0) : les décalages
                statiques vivent donc sur un <g> parent, et le <g ref> animé part de (0,0). */}
            <g transform="translate(54, -18)" opacity={prop === "trumpet" ? 0 : 1}>
              <g ref={farArmRef}>
                <FarArmShape />
              </g>
            </g>

            {/* Torse + pattes */}
            <g ref={torsoRef}>
              <TorsoShape />
            </g>

            {/* Médaillon Émeraude & Or sur le poitrail (Stade 2+) */}
            {showCrestGem && (
              <g transform="translate(26, -2)">
                <ChestGem />
              </g>
            )}

            {/* Écharpe académique (Stade 3+) */}
            {showScarf && (
              <g ref={scarfRef} transform="translate(4, -30)">
                <ScarfShape />
              </g>
            )}

            {/* Stéthoscope porté autour du cou */}
            {prop === "stethoscope" && (
              <g transform="translate(6, -26)">
                <StethoscopeShape />
              </g>
            )}

            {/* Bras avant : dessiné APRÈS écharpe et stéthoscope pour que l'objet tenu reste visible */}
            <g transform="translate(-16, -24)">
              <g ref={nearArmRef}>
                <NearArmShape
                  held={
                    prop === "trophy" ? <HeldTrophy /> : prop === "checklist" ? <HeldChecklist /> : null
                  }
                />
              </g>
            </g>

            {/* Trompette : le bras lointain est remplacé par un bras qui la tient réellement */}
            {prop === "trumpet" && <TrumpetArm />}

            {/* TÊTE ARTICULÉE EN 3/4 */}
            <g transform="translate(4, -102)">
            <g ref={headRef}>
              {/* Base tête illustrée Nano Banana 3 (cou fondu sans couture) */}
              <HeadShape />

              {/* VISAGE VECTORIEL NATIF 60 FPS */}
              {/* 1. Bouche (7 visèmes calés sur la commissure 3/4) */}
              <g transform="translate(50, 39)">
                {activeMouth === "openJoy" && (
                  <g>
                    <path
                      d="M -11 -3 L 24 -2 Q 7 19 -11 -3 Z"
                      fill="#40121B"
                      stroke="#0E3B28"
                      strokeWidth="3"
                      strokeLinejoin="round"
                    />
                    <ellipse cx="7" cy="7" rx="8" ry="4.5" fill="#F27D82" />
                  </g>
                )}
                {activeMouth === "fireRoar" && (
                  <g>
                    <ellipse
                      cx="8"
                      cy="0"
                      rx="16"
                      ry="11"
                      fill="#4A1216"
                      stroke="#0E3B28"
                      strokeWidth="3.2"
                    />
                    <ellipse cx="12" cy="1" rx="11" ry="8" fill="#FFB238" />
                  </g>
                )}
                {activeMouth === "wince" && (
                  <ellipse
                    cx="4"
                    cy="2"
                    rx="7"
                    ry="5.5"
                    fill="#4A1722"
                    stroke="#0E3B28"
                    strokeWidth="2.8"
                  />
                )}
                {activeMouth === "talkMid" && (
                  <ellipse
                    cx="4"
                    cy="2"
                    rx="9"
                    ry="5.2"
                    fill="#40121B"
                    stroke="#0E3B28"
                    strokeWidth="2.8"
                  />
                )}
              </g>

              {/* 2. Yeux vectoriels avec masques <clipPath> exacts (0 débordement paupière) */}
              {/* Œil Gauche (avant 3/4) */}
              <g transform="translate(4, -10)">
                {showHappyEyes ? (
                  <path
                    d="M -15 5 Q 0 -11 15 5"
                    fill="none"
                    stroke="#0E3B28"
                    strokeWidth="5.2"
                    strokeLinecap="round"
                  />
                ) : (
                  <g>
                    <g clipPath={`url(#${leftEyeClipId})`}>
                      <ellipse cx="0" cy="0" rx="18" ry="22" fill="#FFFFFF" />
                      <g transform={`translate(${4 + pupilOffsetX}, ${2 + pupilOffsetY})`}>
                      <g ref={leftPupilRef}>
                        <ellipse cx="0" cy="0" rx="12" ry="15" fill="#104F35" />
                        <ellipse cx="0" cy="0" rx="8" ry="10" fill="#072318" />
                        <ellipse cx="-4" cy="-7" rx="4.7" ry="5.2" fill="#FFFFFF" />
                        <circle cx="6" cy="7" r="2.1" fill="#FFFFFF" opacity="0.9" />
                      </g>
                      </g>
                      <g ref={leftUpperLidRef} transform="translate(0, -46)">
                        <rect
                          x="-22"
                          y="-24"
                          width="44"
                          height="48"
                          fill="#28BE80"
                          stroke="#0E3B28"
                          strokeWidth="3.8"
                        />
                      </g>
                    </g>
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="18"
                      ry="22"
                      fill="none"
                      stroke="#0E3B28"
                      strokeWidth="3.8"
                    />
                  </g>
                )}
              </g>

              {/* Œil Droit (lointain 3/4) */}
              <g transform="translate(58, -14)">
                {showHappyEyes ? (
                  <path
                    d="M -11 4 Q 0 -8 11 4"
                    fill="none"
                    stroke="#0E3B28"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                  />
                ) : (
                  <g>
                    <g clipPath={`url(#${rightEyeClipId})`}>
                      <ellipse cx="0" cy="0" rx="13" ry="19" fill="#FFFFFF" />
                      <g transform={`translate(${3 + pupilOffsetX * 0.8}, ${2 + pupilOffsetY * 0.8})`}>
                      <g ref={rightPupilRef}>
                        <ellipse cx="0" cy="0" rx="9" ry="13" fill="#104F35" />
                        <ellipse cx="0" cy="0" rx="6" ry="8.5" fill="#072318" />
                        <ellipse cx="-3" cy="-6" rx="3.6" ry="4.2" fill="#FFFFFF" />
                        <circle cx="4" cy="6" r="1.7" fill="#FFFFFF" opacity="0.9" />
                      </g>
                      </g>
                      <g ref={rightUpperLidRef} transform="translate(0, -42)">
                        <rect
                          x="-17"
                          y="-21"
                          width="34"
                          height="42"
                          fill="#28BE80"
                          stroke="#0E3B28"
                          strokeWidth="3.6"
                        />
                      </g>
                    </g>
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="13"
                      ry="19"
                      fill="none"
                      stroke="#0E3B28"
                      strokeWidth="3.6"
                    />
                  </g>
                )}
              </g>

              {/* 3. Sourcils indépendants */}
              <g transform="translate(2, -44)">
                <g ref={leftBrowRef}>
                  <path
                    d="M -12 3 Q 0 -4 12 2"
                    fill="none"
                    stroke="#0E3B28"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </g>
              </g>
              <g transform="translate(59, -47)">
                <g ref={rightBrowRef}>
                  <path
                    d="M -9 3 Q 0 -3 9 3"
                    fill="none"
                    stroke="#0E3B28"
                    strokeWidth="3.8"
                    strokeLinecap="round"
                  />
                </g>
              </g>

              {/* 4. Souffle de feu (strictement actif sur streakFire) */}
              {showFireBreath && (
                <g ref={fireBreathRef} transform="translate(80, 36) rotate(-4)">
                  <ellipse cx="52" cy="-2" rx="64" ry="33" fill="#FF8824" opacity="0.32" />
                  <path
                    d="M 0 0 Q 44 -28 112 -8 Q 48 26 0 0 Z"
                    fill={`url(#${fireGradId})`}
                    stroke="#8F2209"
                    strokeWidth="2.8"
                    strokeLinejoin="round"
                  />
                  <path d="M 8 0 Q 34 -13 72 -4 Q 36 12 8 0 Z" fill="#FFF5C0" />
                </g>
              )}

              {/* 5. Couronne Royale Dorée (Stade 4+ ou prop === "crown") */}
              {showCrown && (
                <g transform="translate(-8, -104) rotate(-3.5) scale(0.9)">
                  <CrownShape />
                </g>
              )}

              {/* 6. Auréole Céleste (Stade 5) */}
              {showHalo && (
                <g transform="translate(-10, -168)">
                <g ref={haloRef}>
                  <ellipse cx="0" cy="0" rx="60" ry="17" fill={`url(#${haloGlowId})`} />
                  <ellipse
                    cx="0"
                    cy="0"
                    rx="51"
                    ry="11"
                    fill="none"
                    stroke="#FFD966"
                    strokeWidth="6"
                  />
                  <ellipse
                    cx="0"
                    cy="0"
                    rx="51"
                    ry="11"
                    fill="none"
                    stroke="#FFF6CC"
                    strokeWidth="2.2"
                  />
                </g>
                </g>
              )}

              {/* 7. Goutte d'empathie BD proprement dégagée hors cornes sur wrongWince */}
              {stance === "wrongWince" && (
                <path
                  d="M -66 -46 Q -56 -24 -66 -18 Q -76 -24 -66 -46 Z"
                  fill="#7DD3FC"
                  stroke="#0369A1"
                  strokeWidth="2.4"
                  opacity="0.92"
                />
              )}
            </g>
            </g>

            {/* 4. Accessoires tenus au premier plan */}
            <g ref={propFrontRef}>
              {prop === "trumpet" && (
                <TrumpetShape />
              )}
              {prop === "fireTorch" && (
                <g transform="translate(108, -8) rotate(10)">
                  <rect
                    x="-6"
                    y="-16"
                    width="12"
                    height="48"
                    rx="4"
                    fill="#8F5428"
                    stroke="#0E3B28"
                    strokeWidth="3"
                  />
                  <ellipse cx="0" cy="-34" rx="22" ry="25" fill="#FFAE38" opacity="0.34" />
                  <path
                    d="M 0 -56 Q 16 -32 0 -20 Q -16 -32 0 -56 Z"
                    fill="#FFD15C"
                    stroke="#8F2209"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <path d="M 0 -46 Q 7 -32 0 -25 Q -7 -32 0 -46 Z" fill="#FFF7D6" />
                </g>
              )}
            </g>

            {/* Gemmes d'Ascension : évolution infinie, une de plus par rang au-delà du stade 5 */}
            {ascension > 0 && (
              <g transform="translate(0, -40)" aria-hidden="true">
                <g>
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0"
                    to="360"
                    dur="16s"
                    repeatCount="indefinite"
                  />
                  {Array.from({ length: Math.min(ascension, 8) }, (_, i) => {
                    const a = (i / Math.min(ascension, 8)) * Math.PI * 2;
                    return (
                      <polygon
                        key={i}
                        points="0,-9 6,0 0,9 -6,0"
                        transform={`translate(${(Math.cos(a) * 150).toFixed(1)} ${(Math.sin(a) * 150).toFixed(1)})`}
                        fill="#FFD966"
                        stroke="#0E3B28"
                        strokeWidth="2.4"
                        strokeLinejoin="round"
                      />
                    );
                  })}
                </g>
              </g>
            )}

            {/* 5. Couche particules locales (étincelles de braise / tap / fanfare + Zzz resting) */}
            <g ref={sparkGroupRef} opacity="0">
              <polygon
                points="94,-96 98,-86 108,-82 98,-78 94,-68 90,-78 80,-82 90,-86"
                fill="#FFD966"
                stroke="#C96442"
                strokeWidth="1.5"
              />
              <circle cx="122" cy="-54" r="5" fill="#FFAE38" />
              <circle cx="-86" cy="-76" r="4.5" fill="#52E5A8" />
              <polygon
                points="118,-108 121,-102 127,-99 121,-96 118,-90 115,-96 109,-99 115,-102"
                fill="#FFF4C2"
              />
            </g>

            {stance === "resting" && (
              <g ref={zzzGroupRef} opacity="0" fill="#64748B" fontFamily="monospace" fontWeight="700">
                <text x="82" y="-128" fontSize="18">
                  z
                </text>
                <text x="98" y="-148" fontSize="24">
                  Z
                </text>
              </g>
            )}
          </g>
        </g>
      </svg>
    </motion.div>
  );
};

export default DawJangDragonPuppet;
