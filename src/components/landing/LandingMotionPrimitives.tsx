import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  motion,
  useAnimationFrame,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
} from "framer-motion";

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Hairline scroll-linked architectural progress ribbon pinned to the sticky header.
 */
export const ScrollProgressRibbon: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="absolute left-0 right-0 -bottom-[2px] h-[3px] origin-left bg-[var(--nb-lime)] pointer-events-none"
    />
  );
};

/**
 * True Cross-Section Continuity Bridge ("Morceau de la section suivante").
 * Peeks upward into the previous section before the incoming section enters,
 * then rides smoothly down with the user's scroll until docking at y: 0 in its home slot.
 * Works identically on mobile touch scroll and desktop scroll — zero hover dependency.
 */
export const ScrollHandoffBridge: React.FC<{
  children: React.ReactNode;
  className?: string;
  startY?: number;
  startRotate?: number;
  startScale?: number;
}> = ({
  children,
  className = "",
  startY = -108,
  startRotate = -5,
  startScale = 0.88,
}) => {
  const reduced = useReducedMotion();
  const anchorRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: anchorRef,
    offset: ["start 102%", "start 46%"],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 24,
    mass: 0.5,
  });

  const y = useTransform(smooth, [0, 1], [startY, 0]);
  const rotate = useTransform(smooth, [0, 1], [startRotate, 0]);
  const scale = useTransform(smooth, [0, 1], [startScale, 1]);

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={anchorRef} className={`relative z-20 ${className}`}>
      <motion.div
        style={{
          y,
          rotate,
          scale,
          willChange: "transform",
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Pronounced scroll-driven inter-section stage transition.
 * Continuously interpolates 3D perspective pitch, scale, and vertical sweep
 * as each editorial color band enters the viewport — unmistakably visible choreography.
 */
export const SectionStageTransition: React.FC<{
  children: React.ReactNode;
  className?: string;
  accentWipe?: string;
}> = ({ children, className, accentWipe }) => {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 98%", "start 32%"],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 145,
    damping: 24,
    mass: 0.55,
  });

  const y = useTransform(smooth, [0, 1], [54, 0]);
  const scale = useTransform(smooth, [0, 1], [0.95, 1]);
  const rotateX = useTransform(smooth, [0, 1], [4, 0]);
  const opacity = useTransform(smooth, [0, 0.35, 1], [0.4, 0.92, 1]);
  const wipeScaleX = useTransform(smooth, [0, 0.85], [0, 1]);

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} style={{ perspective: "1400px" }} className="relative">
      {accentWipe && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: wipeScaleX, backgroundColor: accentWipe }}
          className="h-[3px] w-full origin-left"
        />
      )}
      <motion.div
        style={{
          y,
          scale,
          rotateX,
          opacity,
          transformOrigin: "center top",
        }}
        className={className}
      >
        {children}
      </motion.div>
    </div>
  );
};

/**
 * Legacy-compatible alias with enhanced spring sweep.
 */
export const SectionTransition: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className, delay = 0 }) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 42, scale: 0.96 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.68, delay, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Masked editorial line reveal — observes the OUTER unclipped container with useInView
 * so headlines ALWAYS reveal reliably (never trapped invisible by y: 108% clipping).
 */
export const MaskedLineReveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
  inView?: boolean;
}> = ({ children, delay = 0, className, inView = false }) => {
  const reduced = useReducedMotion();
  const outerRef = useRef<HTMLSpanElement | null>(null);
  const isVisible = useInView(outerRef, { once: true, amount: 0.05 });

  if (reduced) {
    return <span className={`block ${className ?? ""}`}>{children}</span>;
  }

  const shouldReveal = inView ? isVisible : true;

  return (
    <span
      ref={outerRef}
      className="block overflow-hidden pb-[0.1em] -mb-[0.1em]"
    >
      <motion.span
        initial={{ y: "105%", opacity: 0, rotate: 1 }}
        animate={
          shouldReveal
            ? { y: "0%", opacity: 1, rotate: 0 }
            : { y: "105%", opacity: 0, rotate: 1 }
        }
        transition={{ duration: 0.72, delay, ease: MOTION_EASE }}
        className={`block origin-left ${className ?? ""}`}
      >
        {children}
      </motion.span>
    </span>
  );
};

/**
 * Signature 8-spoke / 12-spoke architectural starburst asterisk driven by scroll progress.
 * Inspired by studio editorial punctuation — rotates smoothly as the user scrolls.
 */
export const ScrollAsterisk: React.FC<{
  className?: string;
  spokes?: 8 | 12;
  speed?: number;
}> = ({ className = "h-16 w-16", spokes = 8, speed = 1 }) => {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 22,
  });
  const rotate = useTransform(smoothScroll, [0, 1], [0, 540 * speed]);

  const angles = Array.from({ length: spokes }, (_, i) => (i * 180) / spokes);

  return (
    <motion.svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      style={reduced ? undefined : { rotate }}
      className={`select-none pointer-events-none shrink-0 ${className}`}
    >
      {angles.map((angle) => (
        <rect
          key={angle}
          x="45.5"
          y="6"
          width="9"
          height="88"
          rx="2"
          fill="currentColor"
          transform={`rotate(${angle} 50 50)`}
        />
      ))}
    </motion.svg>
  );
};

/**
 * Continuous GPU-composited marquee ribbon that accelerates and reverses with scroll velocity.
 */
export const VelocityMarqueeRibbon: React.FC<{
  items: string[];
  variant?: "lime" | "plum";
  baseSpeed?: number;
}> = ({ items, variant = "lime", baseSpeed = 42 }) => {
  const reduced = useReducedMotion();
  const baseX = useMotionValue(0);
  const { scrollY } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, {
    damping: 45,
    stiffness: 320,
  });
  const velocityFactor = useTransform(smoothVelocity, [-2400, 0, 2400], [-3.2, 0, 3.2]);
  const starRotate = useMotionValue(0);

  const trackRef = useRef<HTMLDivElement | null>(null);

  useAnimationFrame((_t, delta) => {
    if (reduced) return;
    const dt = Math.min(delta / 1000, 0.05);
    const boost = velocityFactor.get();
    const moveBy = (baseSpeed + Math.abs(boost) * 34) * dt * (boost < -0.35 ? -1 : 1);
    const trackWidth = trackRef.current ? trackRef.current.scrollWidth / 2 : 1200;
    let next = baseX.get() - moveBy;
    if (next <= -trackWidth) next += trackWidth;
    if (next > 0) next -= trackWidth;
    baseX.set(next);
    starRotate.set((starRotate.get() + dt * (55 + Math.abs(boost) * 90)) % 360);
  });

  const repeated = [...items, ...items, ...items, ...items];
  const isLime = variant === "lime";

  return (
    <div
      aria-label="Points clés DawJang"
      className={`relative w-full overflow-hidden border-y-[1.5px] border-[var(--nb-border)] py-3.5 select-none ${
        isLime
          ? "bg-[var(--nb-lime)] text-[#17131F]"
          : "bg-[var(--nb-plum)] text-[#FAF6EC]"
      }`}
    >
      <motion.div
        ref={trackRef}
        style={reduced ? undefined : { x: baseX }}
        className="flex items-center gap-8 w-max will-change-transform"
      >
        {repeated.map((label, idx) => (
          <div
            key={`${label}-${idx}`}
            className="inline-flex items-center gap-8 shrink-0"
          >
            <span className="nb-heading text-[13.5px] sm:text-[14.5px] tracking-[0.04em] uppercase whitespace-nowrap">
              {label}
            </span>
            <motion.span
              aria-hidden="true"
              style={reduced ? undefined : { rotate: starRotate }}
              className={`inline-flex h-4 w-4 items-center justify-center shrink-0 ${
                isLime ? "text-[#17131F]" : "text-[var(--nb-coral)]"
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                <rect x="10.5" y="2" width="3" height="20" rx="1" />
                <rect x="10.5" y="2" width="3" height="20" rx="1" transform="rotate(45 12 12)" />
                <rect x="10.5" y="2" width="3" height="20" rx="1" transform="rotate(90 12 12)" />
                <rect x="10.5" y="2" width="3" height="20" rx="1" transform="rotate(135 12 12)" />
              </svg>
            </motion.span>
          </div>
        ))}
      </motion.div>
    </div>
  );
};

interface KineticEditorialCardProps {
  children: React.ReactNode;
  className?: string;
  backplateColor?: string;
  restRotate?: number;
  delay?: number;
  onClick?: () => void;
}

/**
 * Interactive 3D perspective card with a colored parallax backplate and spring arrival.
 * On hover, card tilts smoothly in 3D toward cursor, springs upright from its rest cant,
 * and separates dynamically from its colored backplate.
 */
export const KineticEditorialCard: React.FC<KineticEditorialCardProps> = ({
  children,
  className = "",
  backplateColor = "var(--nb-violet)",
  restRotate = 0,
  delay = 0,
  onClick,
}) => {
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState(false);

  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const plateX = useMotionValue(6);
  const plateY = useMotionValue(6);

  const springRx = useSpring(rx, { stiffness: 260, damping: 22 });
  const springRy = useSpring(ry, { stiffness: 260, damping: 22 });
  const springPlateX = useSpring(plateX, { stiffness: 260, damping: 22 });
  const springPlateY = useSpring(plateY, { stiffness: 260, damping: 22 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== "mouse" || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    rx.set(-ny * 7.5);
    ry.set(nx * 8.5);
    plateX.set(9 - nx * 7);
    plateY.set(9 - ny * 7);
  };

  const handlePointerEnter = () => {
    setHovered(true);
    if (!reduced) {
      plateX.set(9);
      plateY.set(9);
    }
  };

  const handlePointerLeave = () => {
    setHovered(false);
    rx.set(0);
    ry.set(0);
    plateX.set(6);
    plateY.set(6);
  };

  return (
    <motion.div
      ref={cardRef}
      initial={
        reduced
          ? undefined
          : {
              opacity: 0,
              y: 44,
              rotate: restRotate !== 0 ? restRotate * 1.8 : -1.2,
              scale: 0.95,
            }
      }
      whileInView={
        reduced
          ? undefined
          : {
              opacity: 1,
              y: 0,
              rotate: hovered ? 0 : restRotate,
              scale: 1,
            }
      }
      viewport={{ once: true, amount: 0.16 }}
      transition={{
        duration: 0.62,
        delay,
        ease: MOTION_EASE,
      }}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      style={{ perspective: "950px" }}
      className="relative h-full"
    >
      {/* Colored Offset Parallax Backplate */}
      <motion.div
        aria-hidden="true"
        style={
          reduced
            ? { backgroundColor: backplateColor, transform: "translate(6px, 6px)" }
            : {
                backgroundColor: backplateColor,
                x: springPlateX,
                y: springPlateY,
              }
        }
        className="absolute inset-0 rounded-[14px] border-[1.5px] border-[var(--nb-border)] pointer-events-none"
      />

      {/* Interactive 3D Front Surface */}
      <motion.div
        style={
          reduced
            ? undefined
            : {
                rotateX: springRx,
                rotateY: springRy,
                transformStyle: "preserve-3d",
              }
        }
        animate={reduced ? undefined : { y: hovered ? -4 : 0 }}
        transition={{ duration: 0.22, ease: MOTION_EASE }}
        className={`relative h-full rounded-[14px] border-[1.5px] border-[var(--nb-border)] ${className}`}
      >
        {children}
      </motion.div>
    </motion.div>
  );
};

interface MagneticButtonBaseProps {
  label: string;
  icon?: React.ReactNode;
  variant?: "primary" | "secondary" | "lime" | "plum";
  size?: "sm" | "md";
  className?: string;
}

type MagneticActionButtonProps =
  | (MagneticButtonBaseProps & { to: string; onClick?: () => void })
  | (MagneticButtonBaseProps & {
      to?: undefined;
      onClick: () => void;
      type?: "button" | "submit";
    });

/**
 * High-craft magnetic kinetic button with dual-layer vertical slot-roll label animation
 * and spring-damped cursor attraction on fine pointers.
 */
export const MagneticRollingButton: React.FC<MagneticActionButtonProps> = ({
  label,
  icon,
  variant = "primary",
  size = "md",
  className = "",
  ...rest
}) => {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const springX = useSpring(rawX, { stiffness: 320, damping: 24, mass: 0.4 });
  const springY = useSpring(rawY, { stiffness: 320, damping: 24, mass: 0.4 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 12;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 7;
    rawX.set(dx);
    rawY.set(dy);
  };

  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const variantClass =
    variant === "lime"
      ? "nb-btn-lime"
      : variant === "plum"
      ? "nb-btn-plum"
      : variant === "secondary"
      ? "nb-btn-secondary"
      : "nb-btn-primary";
  const sizeClass = size === "sm" ? "nb-btn-sm" : "";
  const combinedClass = `group/roll ${variantClass} ${sizeClass} ${className}`;

  const innerContent = (
    <>
      <span className="relative inline-flex overflow-hidden leading-[1.15]">
        <span className="inline-block transition-transform duration-300 ease-out group-hover/roll:-translate-y-[125%]">
          {label}
        </span>
        <span
          aria-hidden="true"
          className="absolute inset-0 inline-block translate-y-[125%] transition-transform duration-300 ease-out group-hover/roll:translate-y-0"
        >
          {label}
        </span>
      </span>
      {icon && (
        <span className="inline-flex shrink-0 transition-transform duration-300 ease-out group-hover/roll:translate-x-1">
          {icon}
        </span>
      )}
    </>
  );

  return (
    <motion.div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={reduced ? undefined : { x: springX, y: springY }}
      className="inline-flex"
    >
      {"to" in rest && rest.to ? (
        <Link to={rest.to} onClick={rest.onClick} className={combinedClass}>
          {innerContent}
        </Link>
      ) : (
        <button
          type={"type" in rest && rest.type ? rest.type : "button"}
          onClick={rest.onClick}
          className={combinedClass}
        >
          {innerContent}
        </button>
      )}
    </motion.div>
  );
};

/**
 * Refined spring-damped desktop pointer reticle that morphs smoothly over interactive targets.
 * Strictly disabled on touch devices and prefers-reduced-motion.
 */
export const DesktopCursorReticle: React.FC = () => {
  const reduced = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [hoveringInteractive, setHoveringInteractive] = useState(false);
  const [visible, setVisible] = useState(false);

  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);
  const smoothX = useSpring(cursorX, { stiffness: 420, damping: 32, mass: 0.35 });
  const smoothY = useSpring(cursorY, { stiffness: 420, damping: 32, mass: 0.35 });

  useEffect(() => {
    if (reduced) return;
    const finePointer = window.matchMedia("(pointer: fine) and (hover: hover)").matches;
    if (!finePointer) return;
    setEnabled(true);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
      setVisible(true);

      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(
        target?.closest("a, button, input, select, [role='button'], [role='tab']")
      );
      setHoveringInteractive(isInteractive);
    };

    const onLeave = () => setVisible(false);

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [reduced, cursorX, cursorY]);

  if (!enabled || reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{
        x: smoothX,
        y: smoothY,
      }}
      animate={{
        opacity: visible ? 0.72 : 0,
        scale: hoveringInteractive ? 1.55 : 1,
        rotate: hoveringInteractive ? 45 : 0,
      }}
      transition={{ duration: 0.18, ease: MOTION_EASE }}
      className="fixed top-0 left-0 z-[90] pointer-events-none -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-[3px] border-[1.5px] border-[var(--nb-coral)] dark:border-[var(--nb-lime)] bg-transparent"
    />
  );
};
