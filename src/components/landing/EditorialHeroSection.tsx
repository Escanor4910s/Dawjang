import React, { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { HeroThreeField } from "./HeroThreeField";
import {
  MOTION_EASE,
  MagneticRollingButton,
  MaskedLineReveal,
} from "./LandingMotionPrimitives";

interface EditorialHeroSectionProps {
  isDark: boolean;
  onScrollToModules?: () => void;
}

export const EditorialHeroSection: React.FC<EditorialHeroSectionProps> = ({
  isDark,
}) => {
  const reduced = Boolean(useReducedMotion());
  const heroRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 24,
    mass: 0.5,
  });

  const contentY = useTransform(smoothScroll, [0, 1], [0, 52]);
  const contentOpacity = useTransform(smoothScroll, [0, 0.9], [1, 0.14]);

  return (
    <section
      ref={heroRef}
      aria-label="Présentation de DawJang"
      className="relative min-h-[88svh] sm:min-h-[92svh] flex items-center justify-center overflow-x-clip bg-[var(--nb-lavender)]"
    >
      {/* Full-Bleed Corner-to-Corner Living 3D Kinetic Backdrop */}
      <HeroThreeField isDark={isDark} surface="lavender" centered />

      {/* Featherlight Centered Legibility Cushion (preserves vivid 3D field edge-to-edge) */}
      <div
        aria-hidden="true"
        className="nb-hero-scrim absolute inset-0 pointer-events-none z-[1]"
      />

      {/* Dead-Center Wide Flagship Editorial Stage */}
      <motion.div
        style={
          reduced
            ? undefined
            : {
                y: contentY,
                opacity: contentOpacity,
              }
        }
        className="relative z-[2] mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-10 py-20 sm:py-28 flex flex-col items-center justify-center text-center"
      >
        {/* Single Arresting Wide Panoramic Headline (2 crisp lines on desktop) */}
        <h1 className="nb-display w-full text-[clamp(2.2rem,5.4vw,4.85rem)] leading-[0.98] tracking-[-0.04em] text-[var(--nb-ink)]">
          <MaskedLineReveal
            delay={0.04}
            className="lg:whitespace-nowrap"
          >
            Transformez chaque cours en
          </MaskedLineReveal>
          <MaskedLineReveal
            delay={0.13}
            className="lg:whitespace-nowrap"
          >
            réussite aux{" "}
            <span className="text-[var(--nb-coral)]">examens.</span>
          </MaskedLineReveal>
        </h1>

        {/* Simple, Discreet Wide Sub-Copy */}
        <motion.p
          initial={reduced ? undefined : { opacity: 0, y: 14 }}
          animate={reduced ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.22, ease: MOTION_EASE }}
          className="mt-5 max-w-[680px] text-[13.5px] sm:text-[15px] leading-[1.6] text-[var(--nb-ink)]/80 dark:text-[var(--nb-ink-muted)] font-medium"
        >
          Cours, QCM, résumés, Smart Flashcards et examens blancs réunis dans un
          seul studio de révision.
        </motion.p>

        {/* High-Visibility Centered Conversion CTAs */}
        <motion.div
          initial={reduced ? undefined : { opacity: 0, y: 18 }}
          animate={reduced ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.54, delay: 0.3, ease: MOTION_EASE }}
          className="mt-9 sm:mt-11 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4 w-full sm:w-auto"
        >
          <MagneticRollingButton
            to="/auth"
            label="Commencer gratuitement"
            variant="plum"
            className="w-full sm:w-auto !min-h-[58px] !px-8 sm:!px-10 !text-[15.5px] sm:!text-[16.5px]"
            icon={<ArrowUpRight className="h-5 w-5" aria-hidden="true" />}
          />
          <MagneticRollingButton
            to="/dashboard"
            label="Ouvrir le studio"
            variant="lime"
            className="w-full sm:w-auto !min-h-[58px] !px-8 sm:!px-10 !text-[15.5px] sm:!text-[16.5px]"
            icon={<ArrowRight className="h-5 w-5" aria-hidden="true" />}
          />
        </motion.div>
      </motion.div>
    </section>
  );
};
