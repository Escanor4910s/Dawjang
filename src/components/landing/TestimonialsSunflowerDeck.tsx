import React, { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { ArrowLeft, ArrowRight, MoveHorizontal } from "lucide-react";
import {
  MOTION_EASE,
  MaskedLineReveal,
  ScrollHandoffBridge,
  SectionStageTransition,
} from "./LandingMotionPrimitives";

interface StudentReview {
  id: string;
  author: string;
  initials: string;
  role: string;
  faculty: string;
  outcome: string;
  metricShort: string;
  metricLabel: string;
  quote: string;
  avatar: string;
  accentBg: string;
  accentInk: string;
}

const STUDENT_REVIEWS: StudentReview[] = [
  {
    id: "awa",
    author: "Awa Ndiaye",
    initials: "AN",
    role: "Master 1 Médecine",
    faculty: "FMPO UCAD · Dakar",
    outcome: "16,5/20 au partiel S8",
    metricShort: "16,5/20",
    metricLabel: "Partiel S8",
    quote:
      "En déposant mes annales d'hématologie avec le polycopié de LLC, j'ai retrouvé exactement les Groupages optiques et les pièges de seuils biologiques le jour du partiel.",
    avatar: "/images/landing/student-awa.jpg",
    accentBg: "#F2644E",
    accentInk: "#FAF6EC",
  },
  {
    id: "cheikh",
    author: "Dr. Cheikh Tidiane Sow",
    initials: "CS",
    role: "Interne des Hôpitaux",
    faculty: "CHU Fann · Dakar",
    outcome: "2 h gagnées par chapitre",
    metricShort: "-2 h",
    metricLabel: "Par chapitre",
    quote:
      "Le mode Concours ne pose aucune définition cadeau : il oblige à croiser le terrain clinique, le bilan biologique et la contre-indication comme à l'Internat.",
    avatar: "/images/landing/intern-cheikh.jpg",
    accentBg: "#D9FB52",
    accentInk: "#17131F",
  },
  {
    id: "lucas",
    author: "Lucas Meyer",
    initials: "LM",
    role: "Externe en Médecine",
    faculty: "Faculté Lyon Est",
    outcome: "45 QCM bouclés en 48 min",
    metricShort: "45 QCM",
    metricLabel: "En 48 min",
    quote:
      "Le masquage actif des seuils dans les résumés et la file FSRS-6 suppriment la relecture passive. En deux semaines, mes scores en cardiologie sont passés de 11 à 15.",
    avatar: "/images/landing/extern-lucas.jpg",
    accentBg: "#6D4AFF",
    accentInk: "#FAF6EC",
  },
  {
    id: "ines",
    author: "Inès Benali",
    initials: "IB",
    role: "DCEM 2 Médecine",
    faculty: "FMP Rabat",
    outcome: "Rétention FSRS-6 à 94 %",
    metricShort: "94 %",
    metricLabel: "Rétention FSRS-6",
    quote:
      "Sur téléphone dans les transports, mes Smart Flashcards font remonter uniquement mes erreurs d'examens blancs la veille du contrôle. Je ne révise plus jamais à l'aveugle.",
    avatar: "/images/landing/student-ines.jpg",
    accentBg: "#8BB4FF",
    accentInk: "#17131F",
  },
];

// 4 orbital stations spaced by 90°, starting at 12 o'clock (-90°)
const ORBIT_ANGLES = [-90, 0, 90, 180];

const PortraitAvatar: React.FC<{
  src: string;
  alt: string;
  initials: string;
  sizeClass?: string;
}> = ({ src, alt, initials, sizeClass = "h-12 w-12" }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        aria-hidden="true"
        className={`${sizeClass} shrink-0 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)] flex items-center justify-center nb-mono text-[12px] font-extrabold text-[var(--nb-ink)]`}
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-full object-cover object-top border-[1.5px] border-[var(--nb-border)]`}
    />
  );
};

export const TestimonialsSunflowerDeck: React.FC = () => {
  const reduced = Boolean(useReducedMotion());
  // Unbounded cumulative step for continuous infinite shortest-path rotation
  const [virtualStep, setVirtualStep] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);

  // Continuous scroll-driven sunflower bloom & petal rotation
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 92%", "end 15%"],
  });
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 22,
    mass: 0.5,
  });
  const outerPetalsRotate = useTransform(smoothScroll, [0, 1], [-28, 128]);
  const outerPetalsScale = useTransform(smoothScroll, [0, 0.35, 1], [0.88, 1.02, 0.98]);

  const count = STUDENT_REVIEWS.length;
  const activeIdx = ((virtualStep % count) + count) % count;
  const activeReview = STUDENT_REVIEWS[activeIdx];
  // Active student ALWAYS glides cleanly into 12 o'clock spotlight
  const orbitRotation = -virtualStep * 90;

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
   * Shared Kinetic Sunflower Orbital Wheel rendered in full-circle mode on desktop
   * and framed inside a precision bottom half-sunflower arch on mobile.
   */
  const renderSunflowerWheel = (mode: "desktop" | "mobile") => {
    const isMobileArc = mode === "mobile";
    return (
      <div
        className={
          isMobileArc
            ? "relative h-[316px] w-[316px] flex items-center justify-center select-none"
            : "relative h-[364px] w-[364px] flex items-center justify-center select-none"
        }
      >
        {/* Outer 16-Petal Sunflower Corolla — Continuous Scroll Rotation */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 360 360"
          style={
            reduced
              ? undefined
              : {
                  rotate: outerPetalsRotate,
                  scale: outerPetalsScale,
                }
          }
          className="absolute inset-0 h-full w-full pointer-events-none"
        >
          {Array.from({ length: 16 }, (_, i) => {
            const angle = i * 22.5;
            const fill =
              i % 4 === 0
                ? "#D9FB52"
                : i % 4 === 1
                ? "#FFB5A6"
                : i % 4 === 2
                ? "#CFC2FF"
                : "#FAF6EC";
            return (
              <ellipse
                key={angle}
                cx="180"
                cy="46"
                rx="18"
                ry="40"
                fill={fill}
                stroke="#1B1429"
                strokeWidth="1.8"
                transform={`rotate(${angle} 180 180)`}
              />
            );
          })}
        </motion.svg>

        {/* Inner 12-Petal Accent Ring — Snaps Smoothly on Student Selection */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 360 360"
          animate={
            reduced
              ? undefined
              : {
                  rotate: virtualStep * 45,
                }
          }
          transition={{
            type: "spring",
            stiffness: 180,
            damping: 20,
          }}
          className="absolute inset-[14%] h-[72%] w-[72%] pointer-events-none"
        >
          {Array.from({ length: 12 }, (_, i) => {
            const angle = i * 30;
            return (
              <ellipse
                key={angle}
                cx="180"
                cy="62"
                rx="13"
                ry="30"
                fill={activeReview.accentBg}
                fillOpacity={i % 2 === 0 ? 0.92 : 0.45}
                stroke="#1B1429"
                strokeWidth="1.6"
                transform={`rotate(${angle} 180 180)`}
              />
            );
          })}
        </motion.svg>

        {/* Static 12 O'Clock Spotlight Pointer Notch */}
        <div
          aria-hidden="true"
          className="absolute top-[10px] left-1/2 -translate-x-1/2 z-30 h-3 w-3 rotate-45 border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lime)] pointer-events-none"
        />

        {/* Dashed Orbit Track */}
        <div
          aria-hidden="true"
          className="absolute inset-[12%] rounded-full border-[1.5px] border-dashed border-[var(--nb-border)]/45 pointer-events-none"
        />

        {/* Continuously Rotating Orbital Ring Carrying the 4 Student Portraits */}
        <motion.div
          animate={reduced ? undefined : { rotate: orbitRotation }}
          transition={{
            type: "spring",
            stiffness: 200,
            damping: 24,
            mass: 0.75,
          }}
          className="absolute inset-0"
        >
          {STUDENT_REVIEWS.map((student, idx) => {
            const rad = (ORBIT_ANGLES[idx] * Math.PI) / 180;
            const radiusPct = 38.5;
            const leftPct = 50 + Math.cos(rad) * radiusPct;
            const topPct = 50 + Math.sin(rad) * radiusPct;
            const isCurrent = idx === activeIdx;

            return (
              <motion.button
                key={student.id}
                type="button"
                onClick={() => selectShortestPath(idx)}
                aria-label={`Lire le retour de ${student.author}`}
                aria-pressed={isCurrent}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                }}
                animate={
                  reduced
                    ? undefined
                    : {
                        rotate: -orbitRotation,
                        scale: isCurrent ? 1.18 : 0.94,
                      }
                }
                transition={{
                  type: "spring",
                  stiffness: 240,
                  damping: 22,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-1 transition-shadow cursor-pointer ${
                  isCurrent
                    ? "z-30 bg-[var(--nb-plum)] ring-[3px] ring-[var(--nb-lime)] shadow-[0_10px_22px_rgba(27,20,41,0.3)]"
                    : "z-20 bg-[var(--nb-surface)] border border-[var(--nb-border)] opacity-90 hover:opacity-100"
                }`}
              >
                <PortraitAvatar
                  src={student.avatar}
                  alt={student.author}
                  initials={student.initials}
                  sizeClass={isMobileArc ? "h-12 w-12" : "h-14 w-14"}
                />
              </motion.button>
            );
          })}
        </motion.div>

        {/* Central Sunflower Heart — Active Outcome Metric */}
        <div
          className={`relative z-20 rounded-full border-[2px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[0_10px_28px_rgba(27,20,41,0.28)] flex flex-col items-center text-center px-3 ${
            isMobileArc
              ? "h-[132px] w-[132px] justify-start pt-5"
              : "h-[144px] w-[144px] justify-center"
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeReview.id}
              initial={reduced ? undefined : { opacity: 0, scale: 0.85, y: 6 }}
              animate={reduced ? undefined : { opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.85, y: -6 }}
              transition={{ duration: 0.22, ease: MOTION_EASE }}
              className="flex flex-col items-center"
            >
              <span className="nb-display text-[22px] sm:text-[26px] leading-tight text-[#D9FB52] tabular-nums">
                {activeReview.metricShort}
              </span>
              <span className="text-[11px] font-semibold text-[#BEB4D2] mt-1">
                {activeReview.metricLabel}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="etudiants"
      aria-label="Retours d'étudiants en médecine"
      className="relative bg-[var(--nb-canvas)] overflow-x-clip"
    >
      {/* Cross-Section Continuity Bridge peeking up into the Velvet Plum band */}
      <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6">
        <ScrollHandoffBridge
          startY={-88}
          startRotate={-3.5}
          startScale={0.92}
          className="flex justify-center sm:justify-start"
        >
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[8px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lime)] text-[#17131F] shadow-[3px_3px_0px_var(--nb-border)]">
            <span className="nb-mono text-[11px] font-extrabold tracking-[0.06em]">
              03
            </span>
            <span aria-hidden="true" className="h-3 w-[1.5px] bg-[#17131F]/40" />
            <span className="text-[12px] font-extrabold tracking-tight">
              Retours de promotion · 4,9/5
            </span>
          </div>
        </ScrollHandoffBridge>
      </div>

      <SectionStageTransition
        accentWipe="var(--nb-violet)"
        className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6 pb-14 sm:pb-24"
      >
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-9 sm:mb-14">
          <div className="max-w-2xl">
            <h2 className="nb-display text-[32px] sm:text-[46px] text-[var(--nb-ink)]">
              <MaskedLineReveal inView>Ceux qui préparent</MaskedLineReveal>
              <MaskedLineReveal inView delay={0.08}>
                leurs partiels dessus.
              </MaskedLineReveal>
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--nb-ink-muted)] mr-1">
              <MoveHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Faites tourner le tournesol ou glissez la carte
            </span>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Témoignage précédent"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Témoignage suivant"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* RESPONSIVE KINETIC STAGE:
            - Desktop (lg+): Left = Full Sunflower Wheel, Right = Draggable 3D Fan Quote Stack
            - Mobile (<lg): Top = Draggable 3D Fan Quote Stack, Bottom = Detached Half-Sunflower Rotating Arch */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* SUNFLOWER STAGE — Left on Desktop, Detached Half-Sunflower Below Cards on Mobile */}
          <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col items-center justify-center">
            {/* Desktop Full 360° Kinetic Sunflower Wheel */}
            <div className="hidden lg:flex items-center justify-center">
              {renderSunflowerWheel("desktop")}
            </div>

            {/* Mobile Detached Half-Sunflower Rotary Arch (Left Prev, Top-Center Active, Right Next) */}
            <div className="lg:hidden w-full flex flex-col items-center pt-1">
              <div className="relative h-[222px] w-full max-w-[348px] overflow-hidden border-b-[1.5px] border-[var(--nb-border)] flex justify-center">
                <div className="relative top-[18px] shrink-0">
                  {renderSunflowerWheel("mobile")}
                </div>
              </div>
              <p className="mt-2.5 text-[12px] font-medium text-[var(--nb-ink-muted)] text-center">
                Touchez un portrait à gauche ou à droite pour faire tourner le tournesol
              </p>
            </div>
          </div>

          {/* DRAGGABLE 3D FAN QUOTE STACK — Top on Mobile, Right on Desktop */}
          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="relative h-[354px] sm:h-[340px] w-full">
              {STUDENT_REVIEWS.map((item, idx) => {
                const depth = (idx - activeIdx + count) % count;
                const isTop = depth === 0;

                const stackConfig = [
                  { x: 0, y: 0, rotate: 0, scale: 1, zIndex: 40, opacity: 1 },
                  { x: 14, y: 12, rotate: 3.4, scale: 0.96, zIndex: 30, opacity: 0.92 },
                  { x: -12, y: 22, rotate: -3.2, scale: 0.92, zIndex: 20, opacity: 0.8 },
                  { x: 8, y: 30, rotate: 2, scale: 0.88, zIndex: 10, opacity: 0.6 },
                ][depth];

                return (
                  <motion.div
                    key={item.id}
                    animate={{
                      x: stackConfig.x,
                      y: stackConfig.y,
                      rotate: stackConfig.rotate,
                      scale: stackConfig.scale,
                      opacity: stackConfig.opacity,
                    }}
                    style={{ zIndex: stackConfig.zIndex }}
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
                    dragElastic={0.45}
                    onDragEnd={isTop ? handleCardDragEnd : undefined}
                    whileDrag={isTop ? { scale: 1.02, rotate: -2 } : undefined}
                    onClick={!isTop ? () => selectShortestPath(idx) : undefined}
                    className={`absolute inset-x-0 top-0 select-none ${
                      isTop ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    }`}
                  >
                    {/* Colored Offset Backplate */}
                    <div
                      aria-hidden="true"
                      style={{ backgroundColor: item.accentBg }}
                      className="absolute inset-0 translate-x-[7px] translate-y-[7px] rounded-[18px] border-[1.5px] border-[var(--nb-border)] pointer-events-none"
                    />

                    <article className="relative rounded-[18px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 sm:p-8 flex flex-col justify-between gap-6 min-h-[304px] sm:min-h-[296px]">
                      <div className="space-y-4">
                        {/* Clean Unboxed Editorial Outcome Line (Zero Pill Clutter) */}
                        <div className="flex items-center justify-between gap-3 text-[12.5px] font-bold">
                          <span className="inline-flex items-center gap-2 text-[var(--nb-ink)]">
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: item.accentBg }}
                              className="h-3 w-3 rounded-[3px] border border-[var(--nb-border)] shrink-0"
                            />
                            <span className="tabular-nums">{item.outcome}</span>
                          </span>
                          <span className="text-[12px] font-semibold text-[var(--nb-ink-muted)] truncate">
                            {item.faculty}
                          </span>
                        </div>

                        <p className="text-[15.5px] sm:text-[17px] leading-[1.64] font-medium text-[var(--nb-ink)]">
                          &laquo; {item.quote} &raquo;
                        </p>
                      </div>

                      <div className="pt-4 border-t border-[var(--nb-border-soft)] flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <PortraitAvatar
                            src={item.avatar}
                            alt={item.author}
                            initials={item.initials}
                            sizeClass="h-12 w-12"
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold text-[15px] text-[var(--nb-ink)] truncate">
                              {item.author}
                            </div>
                            <div className="text-[12.5px] text-[var(--nb-ink-muted)] truncate">
                              {item.role}
                            </div>
                          </div>
                        </div>

                        {isTop && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goNext();
                            }}
                            aria-label="Passer au témoignage suivant"
                            className="shrink-0 h-10 px-3.5 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] hover:bg-[var(--nb-lime)] text-[var(--nb-ink)] hover:text-[#17131F] text-[12.5px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            Suivant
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
