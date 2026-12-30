import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Mail, Menu, Phone, Star, X } from "lucide-react";
import "@/styles/landing.css";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatar } from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { HeroHarmonicLoom } from "@/components/landing/HeroHarmonicLoom";
import { MacStudioSandbox } from "@/components/landing/MacStudioSandbox";
import { WisprFlowSpeedSection } from "@/components/landing/WisprFlowSpeedSection";
import { ModulesDeckCarousel } from "@/components/landing/ModulesDeckCarousel";
import { WisprTestimonialsSection } from "@/components/landing/WisprTestimonialsSection";

const HERO_AVATARS = [
  {
    src: "/images/landing/student-awa.jpg",
    name: "Awa Ndiaye · M1 FMPO Dakar",
  },
  {
    src: "/images/landing/intern-cheikh.jpg",
    name: "Dr. Cheikh Sow · Interne Dakar",
  },
  {
    src: "/images/landing/student-ines.jpg",
    name: "Inès Benali · 4e année Rabat",
  },
  {
    src: "/images/landing/extern-lucas.jpg",
    name: "Lucas Meyer · Externe Lyon",
  },
];

const SOCIAL_LINKS = [
  {
    name: "WhatsApp",
    href: "https://wa.me/221768219139",
    svg: (
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.97 1.38-.51.08-1.17.11-1.89-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5.01-4.36-5.16-4.56-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.53.28-.3.61-.38.81-.38.2 0 .4 0 .58.01.19.01.44-.07.68.52.25.6.86 2.09.93 2.24.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.39-.45.53-.15.15-.31.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.42 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.19.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.23.58.35.07.13.07.73-.17 1.41z" />
      </svg>
    ),
  },
  {
    name: "Facebook",
    href: "https://facebook.com",
    svg: (
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
        <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.77-1.63 1.57v1.88h2.78l-.45 2.91h-2.33V22c4.78-.76 8.43-4.92 8.43-9.94z" />
      </svg>
    ),
  },
  {
    name: "Instagram",
    href: "https://instagram.com",
    svg: (
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
        <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23a3.72 3.72 0 0 1-.9 1.38c-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.72 3.72 0 0 1-1.38-.9 3.72 3.72 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.17 8.8 2.16 12 2.16zM12 0C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63c-.79.31-1.46.72-2.13 1.39A5.88 5.88 0 0 0 .63 4.14C.33 4.9.13 5.78.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91.31.79.72 1.46 1.39 2.13.67.67 1.34 1.08 2.13 1.39.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56.79-.31 1.46-.72 2.13-1.39.67-.67 1.08-1.34 1.39-2.13.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.88 5.88 0 0 0-1.39-2.13A5.88 5.88 0 0 0 19.86.63c-.76-.3-1.64-.5-2.91-.56C15.67.01 15.26 0 12 0zm0 5.84A6.16 6.16 0 1 0 18.16 12 6.16 6.16 0 0 0 12 5.84zM12 16a4 4 0 1 1 4-4 4 4 0 0 1-4 4zm6.41-11.85a1.44 1.44 0 1 0 1.44 1.44 1.44 1.44 0 0 0-1.44-1.44z" />
      </svg>
    ),
  },
  {
    name: "X",
    href: "https://x.com",
    svg: (
      <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="currentColor" aria-hidden="true">
        <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64z" />
      </svg>
    ),
  },
  {
    name: "YouTube",
    href: "https://youtube.com",
    svg: (
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
        <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.54 12 3.54 12 3.54s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" />
      </svg>
    ),
  },
];

export default function Landing() {
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const headerBarRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);

  // Unified 60fps DOM choreography:
  // 1) Seamless Hero-melted -> Floating Liquid-Glass Header (--h: 0 -> 1)
  // 2) Wispr Flow [data-corners] scroll-scrubbed section corner morphing (0px <-> 72px)
  useEffect(() => {
    const root = rootRef.current;
    const bar = headerBarRef.current;
    if (!root || !bar) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const cornerNodes = Array.from(
      root.querySelectorAll<HTMLElement>("[data-corners]")
    ).map((el) => ({
      el,
      max: parseFloat(el.getAttribute("data-corners") || "72") || 72,
      t: -1,
      b: -1,
    }));

    let rafId = 0;
    let currentH = -1;

    const tick = () => {
      rafId = 0;
      let needsAnotherFrame = false;

      // 1. Header detachment
      const targetH = Math.min(1, Math.max(0, window.scrollY / 140));
      if (currentH < 0 || reducedMotion) {
        currentH = targetH;
      } else {
        currentH += (targetH - currentH) * 0.16;
        if (Math.abs(targetH - currentH) < 0.002) {
          currentH = targetH;
        } else {
          needsAnotherFrame = true;
        }
      }
      bar.style.setProperty("--h", currentH.toFixed(4));

      // 2. Wispr Flow scroll-scrubbed [data-corners] unrounding/rounding
      const vh = window.innerHeight || 800;
      const maxCap = window.innerWidth < 640 ? 34 : 72;
      for (const s of cornerNodes) {
        if (reducedMotion) {
          s.el.style.borderRadius = "32px";
          continue;
        }
        const rect = s.el.getBoundingClientRect();
        const cap = Math.min(s.max, maxCap);
        const targetTop = Math.max(0, Math.min(cap, rect.top * 0.45));
        const targetBot = Math.max(0, Math.min(cap, (vh - rect.bottom) * 0.45));
        if (s.t < 0) {
          s.t = targetTop;
          s.b = targetBot;
        } else {
          s.t += (targetTop - s.t) * 0.16;
          s.b += (targetBot - s.b) * 0.16;
          if (Math.abs(targetTop - s.t) < 0.05) s.t = targetTop;
          else needsAnotherFrame = true;
          if (Math.abs(targetBot - s.b) < 0.05) s.b = targetBot;
          else needsAnotherFrame = true;
        }
        s.el.style.borderTopLeftRadius = `${s.t.toFixed(1)}px`;
        s.el.style.borderTopRightRadius = `${s.t.toFixed(1)}px`;
        s.el.style.borderBottomLeftRadius = `${s.b.toFixed(1)}px`;
        s.el.style.borderBottomRightRadius = `${s.b.toFixed(1)}px`;
      }

      if (needsAnotherFrame) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    scheduleTick();
    window.addEventListener("scroll", scheduleTick, { passive: true });
    window.addEventListener("resize", scheduleTick, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleTick);
      window.removeEventListener("resize", scheduleTick);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (!el) return;
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: rm ? "auto" : "smooth", block: "start" });
  };

  return (
    <div ref={rootRef} data-landing-surface="true" className="dj-landing">
      {/* ═════════════ HEADER : MELTED IN HERO -> FLOATING LIQUID-GLASS CAPSULE ═════════════ */}
      <header className="dj-header">
        <div ref={headerBarRef} className="dj-header-bar">
          <Link
            to="/"
            className="dj-brand-link"
            aria-label="Accueil DawJang"
            onClick={() => {
              setMobileMenuOpen(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <DawJangDragonIcon className="dj-brand-icon h-7 w-7 sm:h-8 sm:w-8 text-[var(--dj-brand)]" />
            <DawJangWordmark className="text-[18px] sm:text-[20px] leading-none" />
          </Link>

          <nav className="dj-nav" aria-label="Navigation principale">
            <a
              href="#studio-mac"
              className="dj-nav-pill"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("studio-mac");
              }}
            >
              Studio
            </a>
            <a
              href="#flux-wispr"
              className="dj-nav-pill"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("flux-wispr");
              }}
            >
              Méthode
            </a>
            <a
              href="#modules"
              className="dj-nav-pill"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("modules");
              }}
            >
              Modules
            </a>
            <a
              href="#avis"
              className="dj-nav-pill"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("avis");
              }}
            >
              Avis
            </a>
            <Link to="/tarifs" className="dj-nav-pill">
              Tarifs
            </Link>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle />
            <div className="hidden min-[360px]:block">
              <UserAvatar inHeader />
            </div>
            <Link
              to="/dashboard"
              className="dj-btn-primary dj-btn-sm dj-header-cta"
            >
              <span>Ouvrir le studio</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={mobileMenuOpen}
              className="dj-mobile-burger items-center justify-center h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-[var(--dj-line-strong)] bg-[var(--dj-glass)] text-[var(--dj-ink)] shrink-0"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Sheet */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="dj-mobile-sheet pointer-events-auto mx-4 mt-2 rounded-2xl border border-[var(--dj-line-strong)] bg-[var(--dj-surface)] p-4 shadow-2xl"
            >
              <nav aria-label="Menu mobile" className="flex flex-col gap-1">
                <div className="min-[360px]:hidden pb-2.5 mb-1.5 border-b border-[var(--dj-line)] flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--dj-ink-muted)]">
                    Compte étudiant
                  </span>
                  <UserAvatar inHeader />
                </div>
                <button
                  type="button"
                  onClick={() => scrollToSection("studio-mac")}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-left text-[15px] font-medium text-[var(--dj-ink)] hover:bg-[var(--dj-surface-soft)]"
                >
                  Studio démo (macOS)
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection("flux-wispr")}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-left text-[15px] font-medium text-[var(--dj-ink)] hover:bg-[var(--dj-surface-soft)]"
                >
                  Méthode &amp; Vitesse
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection("modules")}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-left text-[15px] font-medium text-[var(--dj-ink)] hover:bg-[var(--dj-surface-soft)]"
                >
                  Modules
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection("avis")}
                  className="w-full min-h-[44px] rounded-xl px-3.5 text-left text-[15px] font-medium text-[var(--dj-ink)] hover:bg-[var(--dj-surface-soft)]"
                >
                  Avis étudiants
                </button>
                <Link
                  to="/tarifs"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center min-h-[44px] rounded-xl px-3.5 text-[15px] font-medium text-[var(--dj-ink)] hover:bg-[var(--dj-surface-soft)]"
                >
                  Tarifs
                </Link>
                <div className="pt-2 mt-1 border-t border-[var(--dj-line)]">
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="dj-btn-primary w-full"
                  >
                    <span>Ouvrir le studio</span>
                    <ArrowRight
                      className="dj-btn-arrow h-4 w-4"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main>
        {/* ═════════════ SECTION 1 : HERO WITH HARMONIC RIBBON LOOM + HUMAN AVATARS ═════════════ */}
        <section ref={heroRef} id="top" className="dj-hero">
          <HeroHarmonicLoom heroRef={heroRef} />

          <div className="dj-hero-inner w-full space-y-6 sm:space-y-7">
            {/* Student Social Proof Avatar Cluster - Balanced on 320px-375px mobile & single-pill on >=640px */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="flex justify-center px-1"
            >
              <div className="dj-avatar-cluster">
                <div className="flex items-center justify-center gap-2.5 sm:gap-0">
                  <div className="flex items-center sm:pl-0.5">
                    {HERO_AVATARS.map((av) => (
                      <div
                        key={av.name}
                        title={av.name}
                        className="dj-avatar-ring"
                      >
                        <img
                          src={av.src}
                          alt={av.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                    <div className="dj-avatar-ring dj-avatar-count flex items-center justify-center text-[10.5px] sm:text-[11.5px] font-bold">
                      +1,4k
                    </div>
                  </div>

                  {/* Mobile inline stars next to avatars so Row 1 is one balanced line */}
                  <div className="flex sm:hidden items-center gap-0.5 text-[var(--dj-amber)]">
                    {Array.from({ length: 5 }, (_, idx) => (
                      <Star
                        key={idx}
                        className="h-3.5 w-3.5 fill-current shrink-0"
                        aria-hidden="true"
                      />
                    ))}
                    <span className="ml-1 font-mono-metric text-[12px] font-semibold text-[var(--dj-ink)]">
                      4,9/5
                    </span>
                  </div>
                </div>

                <div className="text-center sm:text-left leading-snug">
                  <div className="hidden sm:flex items-center gap-1 text-[var(--dj-amber)]">
                    {Array.from({ length: 5 }, (_, idx) => (
                      <Star
                        key={idx}
                        className="h-3.5 w-3.5 fill-current"
                        aria-hidden="true"
                      />
                    ))}
                    <span className="ml-1 font-mono-metric text-[12px] font-semibold text-[var(--dj-ink)]">
                      4,9/5
                    </span>
                  </div>
                  <div className="text-[12px] sm:text-[12.5px] font-medium text-[var(--dj-ink-muted)] text-balance">
                    Adopté en médecine à Dakar, Saint-Louis, Rabat et Lyon
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Monumental Garamond Display Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.65,
                delay: 0.08,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="dj-display text-[38px] sm:text-[60px] lg:text-[70px] leading-[1.04] text-[var(--dj-ink)] max-w-[17ch] mx-auto px-1"
            >
              Révisez chaque cours comme s&apos;il tombait{" "}
              <span className="dj-display-italic text-[var(--dj-brand)]">
                demain matin.
              </span>
            </motion.h1>

            {/* Crisp Value Prop */}
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.65,
                delay: 0.16,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="max-w-[46ch] mx-auto text-[15.5px] sm:text-[18.5px] leading-[1.6] text-[var(--dj-ink-muted)] px-1"
            >
              Déposez votre polycopié ou vos annales : QCM calibrés aux barèmes
              de faculté, fiches d&apos;objectifs et reprises FSRS-6.
            </motion.p>

            {/* Primary & Secondary CTAs - Full-width aligned thumb targets on <480px mobile */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.65,
                delay: 0.24,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-[300px] sm:max-w-none mx-auto pt-1"
            >
              <Link to="/dashboard" className="dj-btn-primary w-full sm:w-auto">
                <span>Ouvrir le studio</span>
                <ArrowRight
                  className="dj-btn-arrow h-4 w-4"
                  aria-hidden="true"
                />
              </Link>
              <a
                href="#studio-mac"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection("studio-mac");
                }}
                className="dj-btn-secondary w-full sm:w-auto"
              >
                <span>Tester le compte démo</span>
              </a>
            </motion.div>
          </div>
        </section>

        {/* ═════════════ SECTION 2 : FULL INTERACTIVE macOS STUDIO SANDBOX ═════════════ */}
        <MacStudioSandbox />

        {/* ═════════════ SECTION 3 : WISPR FLOW AI SCROLL-MORPHING TRANSITION & SPEED ═════════════ */}
        <WisprFlowSpeedSection />

        {/* ═════════════ SECTION 4 : INTERACTIVE DECK CAROUSEL OF CORE MODULES ═════════════ */}
        <ModulesDeckCarousel />

        {/* ═════════════ SECTION 5 : WISPR FLOW AI WAVE TESTIMONIALS SHOWCASE ═════════════ */}
        <WisprTestimonialsSection />

        {/* ═════════════ SECTION 6 : SCROLL-MORPHING PRE-CTA STAGE ═════════════ */}
        <section className="px-4 sm:px-8 pb-20 sm:pb-28">
          <div
            data-corners="64"
            className="mx-auto max-w-6xl bg-[var(--dj-surface-sage)] border border-[var(--dj-line)] px-6 py-16 sm:px-14 sm:py-20 text-center space-y-7"
          >
            <h2 className="dj-display text-[38px] sm:text-[56px] leading-[1.03] text-[var(--dj-ink)] max-w-[16ch] mx-auto">
              Votre prochain partiel se prépare{" "}
              <span className="dj-display-italic text-[var(--dj-brand)]">
                dès ce soir.
              </span>
            </h2>
            <p className="max-w-lg mx-auto text-[16.5px] leading-[1.6] text-[var(--dj-ink-muted)]">
              Importez votre premier polycopié gratuitement et testez la
              génération calibrée sur vos formats d&apos;examen.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-[300px] sm:max-w-none mx-auto">
              <Link to="/dashboard" className="dj-btn-primary w-full sm:w-auto">
                <span>Ouvrir le studio</span>
                <ArrowRight
                  className="dj-btn-arrow h-4 w-4"
                  aria-hidden="true"
                />
              </Link>
              <Link to="/tarifs" className="dj-btn-secondary w-full sm:w-auto">
                <span>Voir les tarifs</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* ═════════════ EDITORIAL FOOTER WITH SOCIAL MEDIA BRAND ICONS ═════════════ */}
      <footer className="border-t border-[var(--dj-line)] bg-[var(--dj-surface-soft)]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-[var(--dj-line)]">
            <div className="md:col-span-5 space-y-4">
              <Link to="/" className="dj-brand-link">
                <DawJangDragonIcon className="h-7 w-7 text-[var(--dj-brand)]" />
                <DawJangWordmark className="text-[19px] leading-none" />
              </Link>
              <p className="max-w-[38ch] text-[14.5px] leading-[1.65] text-[var(--dj-ink-muted)]">
                Atelier de révision médicale consacré aux examens universitaires
                francophones et aux concours d&apos;internat.
              </p>

              {/* Social Media Brand Icons directly underneath studio description */}
              <div
                className="flex flex-wrap items-center gap-2.5 pt-1"
                aria-label="Réseaux sociaux DawJang"
              >
                {SOCIAL_LINKS.map((soc) => (
                  <a
                    key={soc.name}
                    href={soc.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={soc.name}
                    title={soc.name}
                    className="dj-social-btn"
                  >
                    {soc.svg}
                  </a>
                ))}
              </div>
            </div>

            <div className="md:col-span-4 space-y-2">
              <h3 className="text-[14px] font-semibold text-[var(--dj-ink)] mb-1">
                Studio
              </h3>
              <ul className="space-y-0.5 text-[14.5px]">
                <li>
                  <Link to="/qcm" className="dj-footer-link">
                    Constructeur QCM
                  </Link>
                </li>
                <li>
                  <Link to="/examen-blanc" className="dj-footer-link">
                    Examen blanc
                  </Link>
                </li>
                <li>
                  <Link to="/summaries" className="dj-footer-link">
                    Fiches de cours
                  </Link>
                </li>
                <li>
                  <Link to="/smart-flashcards" className="dj-footer-link">
                    Révision FSRS-6
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2">
              <h3 className="text-[14px] font-semibold text-[var(--dj-ink)] mb-1">
                Informations
              </h3>
              <ul className="space-y-0.5 text-[14.5px]">
                <li>
                  <Link to="/tarifs" className="dj-footer-link">
                    Tarifs
                  </Link>
                </li>
                <li>
                  <Link to="/confidentialite" className="dj-footer-link">
                    Confidentialité
                  </Link>
                </li>
                <li>
                  <Link to="/conditions" className="dj-footer-link">
                    Conditions (CGU)
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setContactModalOpen(true)}
                    className="dj-footer-link font-semibold text-[var(--dj-brand)] bg-transparent border-0 p-0 cursor-pointer"
                  >
                    Support étudiant
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[13px] text-[var(--dj-ink-muted)]">
            <span>© 2026 DawJang. Tous droits réservés.</span>
            <span>Sauvegarde locale et synchronisation sécurisée.</span>
          </div>
        </div>
      </footer>

      {/* Support Dialog */}
      <Dialog open={contactModalOpen} onOpenChange={setContactModalOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="dj-display text-2xl font-semibold">
              Support étudiant
            </DialogTitle>
            <DialogDescription>
              Assistance directe pour votre compte, votre abonnement ou vos
              suggestions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-[14px]">
            <div className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-muted-foreground inline-flex items-center gap-2">
                  <Phone
                    className="h-4 w-4 text-primary shrink-0"
                    aria-hidden="true"
                  />
                  <span>Téléphone</span>
                </span>
                <a
                  href="tel:+221768219139"
                  className="font-mono-metric font-medium text-foreground hover:underline"
                >
                  +221 76 821 91 39
                </a>
              </div>

              <div className="h-px w-full bg-border" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-muted-foreground inline-flex items-center gap-2">
                  <Mail
                    className="h-4 w-4 text-primary shrink-0"
                    aria-hidden="true"
                  />
                  <span>E-mail</span>
                </span>
                <a
                  href="mailto:tallathiam232@gmail.com"
                  className="font-mono-metric font-medium text-foreground hover:underline break-all"
                >
                  tallathiam232@gmail.com
                </a>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setContactModalOpen(false)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
