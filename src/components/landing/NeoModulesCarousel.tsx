import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type PanInfo,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  GraduationCap,
  Home,
  Layers,
  MoveHorizontal,
} from "lucide-react";
import {
  MOTION_EASE,
  MaskedLineReveal,
  ScrollHandoffBridge,
  SectionStageTransition,
} from "./LandingMotionPrimitives";

interface RealCoreModule {
  id: string;
  shortLabel: string;
  category: string;
  name: string;
  routeLabel: string;
  summary: string;
  checkpoints: [string, string, string];
  accentBg: string;
  accentInk: string;
  route: string;
  icon: React.ElementType;
}

/**
 * 100% aligned with the 6 core sidebar pillars in src/components/AppSidebar.tsx
 * and src/pages/Dashboard.tsx.
 */
const REAL_CORE_MODULES: RealCoreModule[] = [
  {
    id: "dashboard",
    shortLabel: "Accueil",
    category: "Pilotage quotidien",
    name: "Accueil & Rythme",
    routeLabel: "Tableau de bord",
    summary:
      "Retrouvez votre séance du jour, vos travaux récents, votre historique d'activité sur 28 jours, vos 7 thèmes du studio et votre Compagnon Dragon évolutif.",
    checkpoints: [
      "Séance du jour et reprise directe de vos dernières séries",
      "Suivi de régularité sur 28 jours et objectifs quotidiens",
      "7 palettes de thèmes personnalisables et Compagnon Dragon",
    ],
    accentBg: "#6D4AFF",
    accentInk: "#FAF6EC",
    route: "/dashboard",
    icon: Home,
  },
  {
    id: "library",
    shortLabel: "Cours",
    category: "Bibliothèque académique",
    name: "Bibliothèque de Cours",
    routeLabel: "Mes polycopiés",
    summary:
      "Importez vos polycopiés PDF et cours structurés dans un seul espace synchronisé, prêts à alimenter vos QCM, vos résumés et vos fiches de révision.",
    checkpoints: [
      "Import rapide de polycopiés PDF et organisation par matière",
      "Lecteur intégré accessible côte à côte pendant vos révisions",
      "Cache local pour relire vos supports même hors connexion",
    ],
    accentBg: "#F2644E",
    accentInk: "#FAF6EC",
    route: "/library",
    icon: BookOpen,
  },
  {
    id: "qcm",
    shortLabel: "QCM",
    category: "Entraînement & Concours",
    name: "Constructeur QCM",
    routeLabel: "Atelier QCM",
    summary:
      "Générez des séries ciblées à partir de vos propres cours et annales de faculté, en choisissant entre mode Entraînement progressif et mode Concours exigeant.",
    checkpoints: [
      "Calibrage fidèle aux formats docimologiques de votre faculté",
      "Correction détaillée item par item avec explication clinique",
      "Reprise instantanée de vos séries en cours et erreurs ciblées",
    ],
    accentBg: "#D9FB52",
    accentInk: "#17131F",
    route: "/qcm",
    icon: CheckCircle2,
  },
  {
    id: "summaries",
    shortLabel: "Résumés",
    category: "Synthèse active",
    name: "Résumés par Objectifs",
    routeLabel: "Fiches de cours",
    summary:
      "Condensez un polycopié volumineux en une fiche claire articulée autour des objectifs d'examen, des conduites à tenir et des valeurs seuils à connaître.",
    checkpoints: [
      "Structuration directe depuis vos polycopiés importés",
      "Édition libre et sauvegarde synchronisée dans votre espace",
      "Mise en relief des notions clés et pièges récurrents",
    ],
    accentBg: "#8BB4FF",
    accentInk: "#17131F",
    route: "/summaries",
    icon: FileText,
  },
  {
    id: "flashcards",
    shortLabel: "Fiches",
    category: "Mémoire long terme",
    name: "Flashcards & Smart Cards",
    routeLabel: "Répétition espacée",
    summary:
      "Enchaînez vos flashcards classiques ou laissez les Smart Flashcards FSRS-6 programmer automatiquement chaque carte juste avant la courbe d'oubli.",
    checkpoints: [
      "Double espace dédié : Flashcards classiques et Smart Flashcards",
      "Algorithme FSRS-6 adapté à la difficulté réelle de chaque notion",
      "Révision rapide sur téléphone avec fonctionnement hors-ligne",
    ],
    accentBg: "#FDE957",
    accentInk: "#17131F",
    route: "/smart-flashcards",
    icon: Layers,
  },
  {
    id: "exams",
    shortLabel: "Examens",
    category: "Simulation d'épreuve",
    name: "Examens Blancs",
    routeLabel: "Conditions réelles",
    summary:
      "Testez votre endurance avant le jour J dans un environnement chronométré complet, avec bilan de performance et identification immédiate des points à renforcer.",
    checkpoints: [
      "Épreuves chronométrées calibrées sur vos disciplines",
      "Correction complète en fin de session et calcul de votre score",
      "Passage fluide entre entraînement ciblé et simulation globale",
    ],
    accentBg: "#F2644E",
    accentInk: "#FAF6EC",
    route: "/examen-blanc",
    icon: GraduationCap,
  },
];

// 6 orbital positions spaced by 60°, starting at 12 o'clock (-90°)
const HEX_ANGLES = [-90, -30, 30, 90, 150, 210];

export const NeoModulesCarousel: React.FC = () => {
  const reduced = Boolean(useReducedMotion());
  // Unbounded cumulative step ensures continuous shortest-path rotation forever (no 300° snap-backs)
  const [virtualStep, setVirtualStep] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);

  const count = REAL_CORE_MODULES.length;
  const activeIdx = ((virtualStep % count) + count) % count;
  const activeMod = REAL_CORE_MODULES[activeIdx];
  const ActiveIcon = activeMod.icon;

  // Continuous scroll-linked kinetic gear rotation (alive on mobile touch scroll & desktop)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 92%", "end 15%"],
  });
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 22,
    mass: 0.5,
  });
  const gearRotate = useTransform(smoothScroll, [0, 1], [-36, 108]);
  const gearScale = useTransform(smoothScroll, [0, 0.35, 1], [0.9, 1.02, 0.99]);

  // Continuous barillet angle: selected station ALWAYS rotates cleanly into 12 o'clock spotlight
  const barilletRotation = -virtualStep * 60;

  const goPrev = () => setVirtualStep((s) => s - 1);
  const goNext = () => setVirtualStep((s) => s + 1);

  const selectShortestPath = (targetIdx: number) => {
    let delta = (targetIdx - activeIdx + count) % count;
    if (delta > count / 2) delta -= count;
    if (delta !== 0) {
      setVirtualStep((s) => s + delta);
    }
  };

  const handleCardDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -45 || info.velocity.x < -260) {
      goNext();
    } else if (info.offset.x > 45 || info.velocity.x > 260) {
      goPrev();
    }
  };

  /**
   * Shared mechanical kinetic compass drum rendered in full-circle mode on desktop
   * and framed inside a precision bottom half-arc viewport on mobile.
   */
  const renderCompassDrum = (mode: "desktop" | "mobile") => {
    const isMobileArc = mode === "mobile";
    return (
      <div
        className={
          isMobileArc
            ? "relative h-[328px] w-[328px] flex items-center justify-center select-none"
            : "relative h-[382px] w-[382px] flex items-center justify-center select-none"
        }
      >
        {/* Outer 24-Tooth Precision Architectural Bevel Ring — Scroll-Driven */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 380 380"
          style={
            reduced
              ? undefined
              : {
                  rotate: gearRotate,
                  scale: gearScale,
                }
          }
          className="absolute inset-0 h-full w-full pointer-events-none"
        >
          <circle
            cx="190"
            cy="190"
            r="178"
            fill="none"
            stroke="#1B1429"
            strokeOpacity="0.18"
            strokeWidth="1.5"
          />
          {Array.from({ length: 24 }, (_, i) => {
            const angle = i * 15;
            const isHexVertex = i % 4 === 0;
            return (
              <rect
                key={angle}
                x={isHexVertex ? "185" : "187.5"}
                y={isHexVertex ? "5" : "11"}
                width={isHexVertex ? "10" : "5"}
                height={isHexVertex ? "20" : "11"}
                rx="2"
                fill={
                  isHexVertex
                    ? i % 8 === 0
                      ? "#D9FB52"
                      : "#F2644E"
                    : "#1B1429"
                }
                fillOpacity={isHexVertex ? 1 : 0.35}
                stroke="#1B1429"
                strokeWidth={isHexVertex ? "1.4" : "0"}
                transform={`rotate(${angle} 190 190)`}
              />
            );
          })}
        </motion.svg>

        {/* Inner 6-Blade Mechanical Aperture Iris — Twists & Morphs Accent Color per Module */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 380 380"
          animate={
            reduced
              ? undefined
              : {
                  rotate: virtualStep * 60,
                }
          }
          transition={{
            type: "spring",
            stiffness: 175,
            damping: 20,
          }}
          className="absolute inset-[13%] h-[74%] w-[74%] pointer-events-none"
        >
          {Array.from({ length: 6 }, (_, i) => {
            const angle = i * 60;
            return (
              <polygon
                key={angle}
                points="190,28 232,82 190,116 148,82"
                fill={activeMod.accentBg}
                fillOpacity={i % 2 === 0 ? 0.88 : 0.38}
                stroke="#1B1429"
                strokeWidth="1.8"
                transform={`rotate(${angle} 190 190)`}
              />
            );
          })}
        </motion.svg>

        {/* Static 12 O'Clock Spotlight Pointer Notch */}
        <div
          aria-hidden="true"
          className="absolute top-[10px] left-1/2 -translate-x-1/2 z-30 h-3 w-3 rotate-45 border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lime)] pointer-events-none"
        />

        {/* Dashed Mechanical Track */}
        <div
          aria-hidden="true"
          className="absolute inset-[11%] rounded-full border-[1.5px] border-dashed border-[var(--nb-border)]/40 pointer-events-none"
        />

        {/* Continuously Rotating 6-Station Orbital Drum (Icons Only — Zero Index Codes) */}
        <motion.div
          animate={reduced ? undefined : { rotate: barilletRotation }}
          transition={{
            type: "spring",
            stiffness: 195,
            damping: 23,
            mass: 0.78,
          }}
          className="absolute inset-0"
        >
          {REAL_CORE_MODULES.map((mod, idx) => {
            const ModIcon = mod.icon;
            const rad = (HEX_ANGLES[idx] * Math.PI) / 180;
            const radiusPct = 39.5;
            const leftPct = 50 + Math.cos(rad) * radiusPct;
            const topPct = 50 + Math.sin(rad) * radiusPct;
            const isCurrent = idx === activeIdx;

            return (
              <motion.button
                key={mod.id}
                type="button"
                onClick={() => selectShortestPath(idx)}
                aria-label={`Afficher le module ${mod.name}`}
                aria-pressed={isCurrent}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                animate={
                  reduced
                    ? undefined
                    : {
                        rotate: -barilletRotation,
                        scale: isCurrent ? 1.2 : 0.94,
                      }
                }
                transition={{
                  type: "spring",
                  stiffness: 245,
                  damping: 22,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 h-[54px] w-[54px] sm:h-[58px] sm:w-[58px] rounded-full border-[1.5px] border-[var(--nb-border)] flex items-center justify-center cursor-pointer transition-shadow ${
                  isCurrent
                    ? "z-30 bg-[var(--nb-plum)] text-[#D9FB52] ring-[3px] ring-[var(--nb-lime)] shadow-[0_12px_24px_rgba(27,20,41,0.34)]"
                    : "z-20 bg-[var(--nb-surface)] text-[var(--nb-ink)] hover:bg-[var(--nb-lime)] hover:text-[#17131F] shadow-[3px_3px_0px_var(--nb-border)]"
                }`}
              >
                <ModIcon className="h-[20px] w-[20px]" aria-hidden="true" />
              </motion.button>
            );
          })}
        </motion.div>

        {/* Central Velvet Plum Core Readout */}
        <div
          className={`relative z-20 rounded-full border-[2px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[0_12px_28px_rgba(27,20,41,0.3)] flex flex-col items-center text-center px-3 ${
            isMobileArc
              ? "h-[136px] w-[136px] justify-start pt-5"
              : "h-[148px] w-[148px] justify-center"
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeMod.id}
              initial={reduced ? undefined : { opacity: 0, scale: 0.86, y: 6 }}
              animate={reduced ? undefined : { opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.86, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="flex flex-col items-center"
            >
              <ActiveIcon
                className="h-5 w-5 text-[#D9FB52] mb-1.5"
                aria-hidden="true"
              />
              <span className="nb-heading text-[16px] sm:text-[18px] leading-tight text-[#FAF6EC]">
                {activeMod.shortLabel}
              </span>
              {!isMobileArc && (
                <span className="text-[11px] font-medium text-[#BEB4D2] mt-1">
                  {activeMod.routeLabel}
                </span>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="modules"
      aria-label="Les six piliers du studio DawJang"
      className="relative nb-band-rule bg-[var(--nb-canvas)] overflow-x-clip"
    >
      {/* Cross-Section Handoff Architectural Marker peeking cleanly into the band above */}
      <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6">
        <ScrollHandoffBridge
          startY={-88}
          startRotate={3}
          startScale={0.92}
          className="flex justify-center sm:justify-end"
        >
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[8px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-coral)] text-[#17131F] shadow-[3px_3px_0px_var(--nb-border)]">
            <span className="nb-mono text-[11px] font-extrabold tracking-[0.06em]">
              01
            </span>
            <span aria-hidden="true" className="h-3 w-[1.5px] bg-[#17131F]/40" />
            <span className="text-[12px] font-extrabold tracking-tight">
              Les six piliers du studio
            </span>
          </div>
        </ScrollHandoffBridge>
      </div>

      <SectionStageTransition
        accentWipe="var(--nb-coral)"
        className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6 pb-14 sm:pb-24"
      >
        {/* Editorial Section Header + Direct Rotary Controls */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-9 sm:mb-14">
          <div className="max-w-2xl">
            <h2 className="nb-display text-[32px] sm:text-[48px] text-[var(--nb-ink)]">
              <MaskedLineReveal inView>Six piliers natifs,</MaskedLineReveal>
              <MaskedLineReveal inView delay={0.08}>
                un seul atelier de révision.
              </MaskedLineReveal>
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--nb-ink-muted)] mr-1">
              <MoveHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Cliquez sur la boussole ou glissez les cartes
            </span>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Outil précédent"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Outil suivant"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* RESPONSIVE KINETIC STAGE:
            - Desktop (lg+): Left = Full 6-Station Compass, Right = Draggable 3D Card Stack
            - Mobile (<lg): Top = Draggable 3D Card Stack, Bottom = Detached Half-Compass Rotating Dial */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* COMPASS STAGE — Left on Desktop, Detached Half-Wheel Below Cards on Mobile */}
          <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col items-center justify-center">
            {/* Desktop Full 360° Kinetic Barillet */}
            <div className="hidden lg:flex items-center justify-center">
              {renderCompassDrum("desktop")}
            </div>

            {/* Mobile Detached Half-Compass Rotary Arch (Top 180° Arc — Center Active, Left Prev, Right Next) */}
            <div className="lg:hidden w-full flex flex-col items-center pt-1">
              <div className="relative h-[202px] w-full max-w-[348px] overflow-hidden border-b-[1.5px] border-[var(--nb-border)] flex justify-center">
                <div className="relative top-[18px] shrink-0">
                  {renderCompassDrum("mobile")}
                </div>
              </div>
              <p className="mt-2.5 text-[12px] font-medium text-[var(--nb-ink-muted)] text-center">
                Touchez un icône à gauche ou à droite pour faire pivoter la boussole
              </p>
            </div>
          </div>

          {/* DRAGGABLE 3D FANNED CARD STACK — Top on Mobile, Right on Desktop */}
          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="relative h-[432px] sm:h-[404px] w-full">
              {REAL_CORE_MODULES.map((mod, idx) => {
                const depth = (idx - activeIdx + count) % count;
                const isTop = depth === 0;
                const ModIcon = mod.icon;

                const stackConfig =
                  depth === 0
                    ? { x: 0, y: 0, rotate: 0, scale: 1, zIndex: 40, opacity: 1 }
                    : depth === 1
                    ? { x: 14, y: 12, rotate: 3.1, scale: 0.96, zIndex: 30, opacity: 0.92 }
                    : depth === 2
                    ? { x: -12, y: 22, rotate: -2.9, scale: 0.92, zIndex: 20, opacity: 0.8 }
                    : depth === 3
                    ? { x: 8, y: 30, rotate: 1.8, scale: 0.88, zIndex: 10, opacity: 0.58 }
                    : { x: 0, y: 34, rotate: 0, scale: 0.84, zIndex: 5, opacity: 0 };

                return (
                  <motion.div
                    key={mod.id}
                    animate={{
                      x: stackConfig.x,
                      y: stackConfig.y,
                      rotate: stackConfig.rotate,
                      scale: stackConfig.scale,
                      opacity: stackConfig.opacity,
                    }}
                    style={{
                      zIndex: stackConfig.zIndex,
                      pointerEvents: depth > 3 ? "none" : "auto",
                    }}
                    transition={
                      reduced
                        ? { duration: 0.15 }
                        : {
                            type: "spring",
                            stiffness: 255,
                            damping: 24,
                            mass: 0.72,
                          }
                    }
                    drag={isTop && !reduced ? "x" : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.44}
                    onDragEnd={isTop ? handleCardDragEnd : undefined}
                    whileDrag={isTop ? { scale: 1.02, rotate: -2 } : undefined}
                    onClick={!isTop ? () => selectShortestPath(idx) : undefined}
                    className={`absolute inset-x-0 top-0 select-none ${
                      isTop ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    }`}
                  >
                    {/* Colored Offset Architectural Backplate */}
                    <div
                      aria-hidden="true"
                      style={{ backgroundColor: mod.accentBg }}
                      className="absolute inset-0 translate-x-[7px] translate-y-[7px] rounded-[18px] border-[1.5px] border-[var(--nb-border)] pointer-events-none"
                    />

                    <article className="relative rounded-[18px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 sm:p-8 flex flex-col justify-between gap-5 min-h-[382px] sm:min-h-[358px]">
                      <div className="space-y-4">
                        {/* Clean Unboxed Editorial Kicker (Zero Pill Clutter) */}
                        <div className="flex items-center justify-between gap-3 text-[12.5px] font-bold text-[var(--nb-ink-muted)]">
                          <span className="inline-flex items-center gap-2 text-[var(--nb-ink)]">
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: mod.accentBg }}
                              className="h-3 w-3 rounded-[3px] border border-[var(--nb-border)] shrink-0"
                            />
                            <ModIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{mod.category}</span>
                          </span>
                          <span className="text-[12px] font-semibold">
                            {mod.routeLabel}
                          </span>
                        </div>

                        {/* Title & Concrete Summary */}
                        <div className="space-y-2">
                          <h3 className="nb-display text-[26px] sm:text-[32px] leading-tight text-[var(--nb-ink)]">
                            {mod.name}
                          </h3>
                          <p className="text-[14.5px] sm:text-[15.5px] leading-[1.6] font-medium text-[var(--nb-ink-muted)]">
                            {mod.summary}
                          </p>
                        </div>

                        {/* 3 Verified Real Capabilities */}
                        <ul className="space-y-2 pt-1">
                          {mod.checkpoints.map((point) => (
                            <li
                              key={point}
                              className="flex items-start gap-2.5 text-[13.5px] font-semibold text-[var(--nb-ink)] leading-snug"
                            >
                              <span className="mt-0.5 h-5 w-5 rounded-[5px] border border-[var(--nb-border)] bg-[var(--nb-lime)] text-[#17131F] inline-flex items-center justify-center shrink-0">
                                <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                              </span>
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Real Module Action Row */}
                      <div className="pt-4 border-t border-[var(--nb-border-soft)] flex items-center justify-between gap-3">
                        <Link
                          to={mod.route}
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[42px] px-4 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[#140E21] text-[#FAF6EC] hover:text-[var(--nb-lime)] hover:border-[var(--nb-lime)] font-extrabold text-[13px] inline-flex items-center gap-2 shadow-[3px_3px_0px_var(--nb-coral)] dark:shadow-[3px_3px_0px_var(--nb-lime)] transition-colors"
                        >
                          <span>Ouvrir {mod.shortLabel}</span>
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>

                        {isTop && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goNext();
                            }}
                            aria-label="Passer au pilier suivant"
                            className="shrink-0 h-[42px] px-3.5 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] hover:bg-[var(--nb-lime)] text-[var(--nb-ink)] hover:text-[#17131F] text-[12.5px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <span>Suivant</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </article>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </SectionStageTransition>
    </section>
  );
};
